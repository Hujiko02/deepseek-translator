const $ = (id) => document.getElementById(id);

async function init() {
  const cfg = await getConfig();
  fillLangSelect($("sourceLang"), Object.keys(LANG_NAMES), cfg.sourceLang, true);
  fillLangSelect($("targetLang"), Object.keys(LANG_NAMES), cfg.targetLang, false);

  $("translateBtn").addEventListener("click", doTranslate);
  $("inputText").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) doTranslate();
  });
  $("copyBtn").addEventListener("click", async () => {
    await navigator.clipboard.writeText($("resultText").innerText);
    $("copyBtn").textContent = "已复制";
    setTimeout(() => ($("copyBtn").textContent = "复制"), 1200);
  });
  $("pageBtn").addEventListener("click", async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    await chrome.tabs.sendMessage(tab.id, { type: "ds:page-translate" }).catch((e) => {
      showStatus("无法在此页面进行整页翻译（请刷新页面后重试）：" + e.message);
    });
    window.close();
  });
  $("settingsLink").addEventListener("click", (e) => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });
}

function fillLangSelect(sel, codes, selected, withAuto) {
  sel.innerHTML = "";
  const add = (code, name) => {
    const opt = document.createElement("option");
    opt.value = code;
    opt.textContent = name;
    if (code === selected) opt.selected = true;
    sel.appendChild(opt);
  };
  if (withAuto) add("auto", LANG_NAMES["auto"]);
  for (const code of codes) {
    if (code === "auto") continue;
    add(code, LANG_NAMES[code]);
  }
}

async function doTranslate() {
  const text = $("inputText").value.trim();
  if (!text) return showStatus("请输入要翻译的文本");
  const sourceLang = $("sourceLang").value;
  const targetLang = $("targetLang").value;
  $("translateBtn").disabled = true;
  $("translateBtn").textContent = "翻译中…";
  $("resultBox").classList.add("hidden");
  showStatus("", true);
  try {
    const cfg = await getConfig();
    const override = { ...cfg, sourceLang, targetLang };
    const resp = await chrome.runtime.sendMessage({
      type: "translateCustom",
      text,
      config: override,
    });
    if (resp && resp.ok) {
      $("resultText").innerText = resp.text;
      $("resultBox").classList.remove("hidden");
    } else {
      showStatus("翻译失败：" + (resp ? resp.error : "未知错误"));
    }
  } catch (e) {
    showStatus("翻译失败：" + e.message);
  } finally {
    $("translateBtn").disabled = false;
    $("translateBtn").textContent = "翻 译";
  }
}

function showStatus(msg, loading) {
  const bar = $("statusBar");
  bar.classList.remove("hidden");
  bar.textContent = msg || "";
  if (!msg) bar.classList.add("hidden");
  bar.className = "status-bar" + (loading ? " loading" : "") + (msg ? "" : " hidden");
}

init();
