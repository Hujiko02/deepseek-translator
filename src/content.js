(() => {
  if (window.__dsTranslatorLoaded) return;
  window.__dsTranslatorLoaded = true;

  let config = null;
  let pageSegments = null;
  let pageTranslating = false;
  let pageBarCollapsed = false;

  const SKIP_TAGS = new Set([
    "SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT",
    "OPTION", "CODE", "PRE", "KBD", "SAMP", "VAR", "SVG", "MATH",
    "IFRAME", "BUTTON", "TEMPLATE", "HEAD", "TITLE", "META", "LINK",
  ]);

  async function loadConfig() {
    const resp = await chrome.runtime.sendMessage({ type: "getConfig" });
    if (resp && resp.ok) config = resp.config;
  }

  /* ---------------- 翻译气泡（多个并存，可拖动） ---------------- */
  const bubbles = [];

  function makeDraggable(el) {
    const header = el.querySelector(".ds-bubble-header");
    if (!header || header.__dsDragReady) return;
    header.__dsDragReady = true;
    header.style.cursor = "move";
    let startX = 0, startY = 0, origLeft = 0, origTop = 0, dragging = false;

    header.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      origLeft = el.offsetLeft;
      origTop = el.offsetTop;
      header.setPointerCapture(e.pointerId);
      el.style.transition = "none";
      e.preventDefault();
    });
    header.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      let left = origLeft + (e.clientX - startX);
      let top = origTop + (e.clientY - startY);
      left = Math.max(0, Math.min(left, window.innerWidth - 40));
      top = Math.max(0, Math.min(top, window.innerHeight - 30));
      el.style.left = left + "px";
      el.style.top = top + "px";
    });
    header.addEventListener("pointerup", (e) => {
      dragging = false;
      try { header.releasePointerCapture(e.pointerId); } catch (err) {}
    });
    header.addEventListener("pointercancel", () => {
      dragging = false;
    });
  }

  function createBubble() {
    const el = document.createElement("div");
    el.id = "ds-translate-bubble";
    el.innerHTML =
      '<div class="ds-bubble-header">' +
      '<span class="ds-bubble-title">DeepSeek 翻译</span>' +
      '<span class="ds-bubble-actions">' +
      '<button class="ds-bubble-copy" title="复制">复制</button>' +
      '<button class="ds-bubble-close" title="关闭">×</button>' +
      "</span></div>" +
      '<div class="ds-bubble-body"></div>';
    el.querySelector(".ds-bubble-close").addEventListener("click", () => closeBubble(el));
    el.querySelector(".ds-bubble-copy").addEventListener("click", () => {
      const txt = el.querySelector(".ds-bubble-body").innerText;
      navigator.clipboard.writeText(txt).then(() => {
        const c = el.querySelector(".ds-bubble-copy");
        c.textContent = "已复制";
        setTimeout(() => (c.textContent = "复制"), 1200);
      });
    });
    makeDraggable(el);
    document.documentElement.appendChild(el);
    bubbles.push(el);
    return el;
  }

  function closeBubble(el) {
    const i = bubbles.indexOf(el);
    if (i >= 0) bubbles.splice(i, 1);
    if (el.parentElement) el.parentElement.removeChild(el);
  }

  function showBubble(html, x, y) {
    const el = createBubble();
    el.querySelector(".ds-bubble-body").innerHTML = html;
    el.style.display = "block";
    el.style.visibility = "hidden";
    const bw = el.offsetWidth;
    const bh = el.offsetHeight;
    let left = x;
    let top = y;
    if (left + bw > window.innerWidth - 8) left = Math.max(8, window.innerWidth - bw - 8);
    if (left < 8) left = 8;
    if (top + bh > window.innerHeight - 8) top = Math.max(8, y - bh - 6);
    if (top < 8) top = 8;
    el.style.left = left + "px";
    el.style.top = top + "px";
    el.style.visibility = "visible";
    return el;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  async function doTranslate(text, x, y) {
    if (!text) return;
    const el = showBubble('<div class="ds-bubble-loading">翻译中…</div>', x, y);
    try {
      const resp = await chrome.runtime.sendMessage({
        type: "translate",
        text: text.slice(0, 4000),
      });
      if (resp && resp.ok) {
        el.querySelector(".ds-bubble-body").innerHTML =
          `<div class="ds-bubble-orig">${esc(text)}</div><div class="ds-bubble-result">${esc(resp.text)}</div>`;
      } else {
        el.querySelector(".ds-bubble-body").innerHTML =
          `<div class="ds-bubble-error">翻译失败：${esc(resp ? resp.error : "未知错误")}</div>`;
      }
    } catch (e) {
      el.querySelector(".ds-bubble-body").innerHTML =
        `<div class="ds-bubble-error">翻译失败：${esc(e.message)}</div>`;
    }
  }

  /* ---------------- 划词翻译（按 T 键） ---------------- */
  function translateSelection() {
    const sel = window.getSelection();
    const text = sel && sel.toString().trim();
    if (!text || !sel.rangeCount) return;
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    const x = rect.right + 4;
    const y = rect.bottom + 4;
    doTranslate(text.slice(0, 4000), x, y);
  }

  document.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() !== "t") return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    translateSelection();
  });

  /* ---------------- 智能过滤（整页翻译用） ---------------- */
  function isMostlyUrl(t) {
    if (/https?:\/\//i.test(t)) return true;
    if (/^\s*www\./i.test(t)) return true;
    if (/^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(\/[^\s]*)?$/.test(t)) return true;
    if (/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(t)) return true;
    return false;
  }

  function isTargetLanguage(t) {
    const target = (config && config.targetLang) || "zh-CN";
    const cjk = (t.match(/[\u4e00-\u9fff]/g) || []).length;
    const latin = (t.match(/[A-Za-z]/g) || []).length;
    const total = t.length;
    if (!total) return false;
    if (target === "zh-CN" || target === "zh-TW") {
      return cjk / total > 0.5;
    }
    if (target === "en") {
      return latin / total > 0.5;
    }
    return false;
  }

  function shouldTranslate(t) {
    if (!t || t.length < 2) return false;
    if (!/[A-Za-z\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(t)) return false;
    if (isMostlyUrl(t)) return false;
    if (isTargetLanguage(t)) return false;
    return true;
  }

  /* ---------------- 整页翻译 ---------------- */
  function collectTextNodes(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (SKIP_TAGS.has(parent.tagName)) return NodeFilter.FILTER_REJECT;
        if (node.isContentEditable) return NodeFilter.FILTER_REJECT;
        if (parent.closest && parent.closest("#ds-translate-bubble, .ds-translate-block")) {
          return NodeFilter.FILTER_REJECT;
        }
        const t = node.textContent.trim();
        if (!shouldTranslate(t)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) nodes.push(n);
    return nodes;
  }

  function collectSegments(root) {
    const nodes = collectTextNodes(root);
    const segments = [];
    for (const node of nodes) {
      segments.push({ id: "s" + segments.length, node, text: node.textContent.trim() });
    }
    return segments;
  }

  function removeAllBlocks() {
    const blocks = document.querySelectorAll(".ds-translate-block");
    blocks.forEach((b) => {
      const orig = b.querySelector(".ds-original");
      if (orig) orig.classList.remove("ds-hidden");
      b.replaceWith(orig || document.createTextNode(""));
    });
  }

  function pageExit() {
    removeAllBlocks();
    pageSegments = null;
    pageTranslating = false;
    document.body.classList.remove("ds-show-original");
    removePageBar();
    pageBarCollapsed = false;
  }

  function toggleOriginal() {
    const showOrig = document.body.classList.toggle("ds-show-original");
    const bar = document.getElementById("ds-page-bar");
    if (bar) {
      const t = bar.querySelector(".ds-page-toggle");
      if (t) t.textContent = showOrig ? "显示译文" : "显示原文";
    }
  }

  function removePageBar() {
    const bar = document.getElementById("ds-page-bar");
    if (bar) bar.remove();
    const float = document.getElementById("ds-page-float");
    if (float) float.remove();
  }

  function setPageBar(text) {
    const b = document.getElementById("ds-page-bar");
    if (!b) return;
    const span = b.querySelector("span");
    if (span) span.textContent = text;
  }

  async function pageTranslate() {
    if (pageSegments) {
      toggleOriginal();
      return;
    }
    if (pageTranslating) return;
    if (!config) await loadConfig();

    removePageBar();
    const bar = document.createElement("div");
    bar.id = "ds-page-bar";
    bar.innerHTML =
      '<span>整页翻译中… <b class="ds-page-progress">0%</b></span>' +
      '<span class="ds-page-actions">' +
      '<button class="ds-page-toggle" title="在原文与译文之间切换">显示原文</button>' +
      '<button class="ds-page-exit" title="退出翻译，恢复原页面">退出翻译</button>' +
      '<button class="ds-page-collapse" title="收起">收起</button>' +
      "</span>";
    bar.querySelector(".ds-page-toggle").addEventListener("click", toggleOriginal);
    bar.querySelector(".ds-page-exit").addEventListener("click", pageExit);
    bar.querySelector(".ds-page-collapse").addEventListener("click", () => {
      pageBarCollapsed = true;
      bar.style.display = "none";
      const float = document.createElement("div");
      float.id = "ds-page-float";
      float.textContent = "翻译";
      float.title = "展开翻译控制栏";
      float.addEventListener("click", () => {
        pageBarCollapsed = false;
        bar.style.display = "flex";
        float.remove();
      });
      document.body.appendChild(float);
    });
    document.body.appendChild(bar);

    const segments = collectSegments(document.body);
    if (!segments.length) {
      setPageBar("未找到可翻译的文本");
      setTimeout(() => { if (!pageSegments) removePageBar(); }, 2000);
      return;
    }

    pageSegments = segments;
    pageTranslating = true;

    const maxChars = (config && config.maxChunkChars) || 1500;
    const chunks = [];
    let cur = [];
    let curLen = 0;
    for (const seg of segments) {
      const len = seg.text.length;
      if (cur.length && curLen + len > maxChars) {
        chunks.push(cur);
        cur = [];
        curLen = 0;
      }
      cur.push(seg);
      curLen += len;
    }
    if (cur.length) chunks.push(cur);

    const updateProgress = (done, total) => {
      const pr = bar.querySelector(".ds-page-progress");
      if (pr) pr.textContent = Math.round((done / total) * 100) + "%";
    };

    let failed = null;
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const payload = chunk.map((s) => ({ id: s.id, text: s.text }));
      try {
        const resp = await chrome.runtime.sendMessage({ type: "translateChunk", chunk: payload });
        if (resp && resp.ok) {
          applyTranslation(chunk, resp.map);
          updateProgress(i + 1, chunks.length);
        } else {
          failed = resp ? resp.error : "未知错误";
          break;
        }
      } catch (e) {
        failed = e.message;
        break;
      }
    }

    pageTranslating = false;
    if (failed) {
      setPageBar("整页翻译失败：" + failed);
      setTimeout(() => { if (!pageSegments) removePageBar(); }, 4000);
    } else {
      const span = bar.querySelector("span");
      span.innerHTML = '整页翻译完成 <span class="ds-page-hint">(可点“显示原文/译文”切换)</span>';
      document.body.classList.remove("ds-show-original");
      const t = bar.querySelector(".ds-page-toggle");
      if (t) t.textContent = "显示原文";
    }
  }

  function applyTranslation(segments, map) {
    for (const seg of segments) {
      const t = map[seg.id];
      if (!t || !seg.node.parentElement) continue;
      const parent = seg.node.parentElement;
      if (parent.closest && parent.closest(".ds-translate-block")) continue;
      const span = document.createElement("span");
      span.className = "ds-translate-block";
      const orig = document.createElement("span");
      orig.className = "ds-original ds-hidden";
      orig.textContent = seg.node.textContent;
      const trans = document.createElement("span");
      trans.className = "ds-translation ds-translated-node";
      trans.textContent = t;
      span.appendChild(orig);
      span.appendChild(trans);
      parent.replaceChild(span, seg.node);
    }
  }

  /* ---------------- 消息监听 ---------------- */
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === "ds:selection-translate") {
      let x = 40, y = 80;
      const sel = window.getSelection();
      if (sel && sel.rangeCount) {
        const r = sel.getRangeAt(0).getBoundingClientRect();
        if (r.width || r.height) { x = r.right + 4; y = r.bottom + 4; }
      }
      doTranslate(msg.text, x, y);
      sendResponse({ ok: true });
    } else if (msg.type === "ds:page-translate") {
      pageTranslate();
      sendResponse({ ok: true });
    }
    return false;
  });

  loadConfig();
  chrome.storage.onChanged.addListener(() => loadConfig());
})();
