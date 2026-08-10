const $ = (id) => document.getElementById(id);

function fillLangSelect(sel, selected, withAuto) {
  sel.innerHTML = "";
  const add = (code, name) => {
    const opt = document.createElement("option");
    opt.value = code;
    opt.textContent = name;
    if (code === selected) opt.selected = true;
    sel.appendChild(opt);
  };
  if (withAuto) add("auto", LANG_NAMES["auto"]);
  for (const code of Object.keys(LANG_NAMES)) {
    if (code === "auto") continue;
    add(code, LANG_NAMES[code]);
  }
}

async function init() {
  const cfg = await getConfig();
  $("apiKey").value = cfg.apiKey;
  $("baseUrl").value = cfg.baseUrl;
  $("model").value = cfg.model;
  fillLangSelect($("sourceLang"), cfg.sourceLang, true);
  fillLangSelect($("targetLang"), cfg.targetLang, false);
  $("temperature").value = cfg.temperature;
  $("tempValue").textContent = cfg.temperature;
  $("thinking").checked = cfg.thinking;
  $("contextMenu").checked = cfg.contextMenu;

  $("temperature").addEventListener("input", () => {
    $("tempValue").textContent = $("temperature").value;
  });
  $("toggleKey").addEventListener("click", () => {
    const input = $("apiKey");
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    $("toggleKey").textContent = show ? "隐藏" : "显示";
  });
  $("testBtn").addEventListener("click", onTest);
  $("saveBtn").addEventListener("click", onSave);
}

async function onTest() {
  const btn = $("testBtn");
  const res = $("testResult");
  const apiKey = $("apiKey").value.trim();
  if (!apiKey) {
    res.textContent = "请先填写 API Key";
    res.className = "test-result fail";
    return;
  }
  btn.disabled = true;
  btn.textContent = "测试中…";
  res.textContent = "";
  try {
    const config = {
      apiKey,
      baseUrl: $("baseUrl").value.trim() || "https://api.deepseek.com",
      model: $("model").value,
    };
    const resp = await chrome.runtime.sendMessage({
      type: "test",
      config,
    });
    if (resp && resp.ok) {
      res.textContent = "连接成功：API Key 有效，模型正常响应";
      res.className = "test-result ok";
    } else {
      res.textContent = "连接失败：" + (resp ? resp.error : "未知错误");
      res.className = "test-result fail";
    }
  } catch (e) {
    res.textContent = "连接失败：" + e.message;
    res.className = "test-result fail";
  } finally {
    btn.disabled = false;
    btn.textContent = "测试连接";
  }
}

async function onSave() {
  const cfg = {
    apiKey: $("apiKey").value.trim(),
    baseUrl: $("baseUrl").value.trim() || "https://api.deepseek.com",
    model: $("model").value,
    sourceLang: $("sourceLang").value,
    targetLang: $("targetLang").value,
    temperature: parseFloat($("temperature").value),
    thinking: $("thinking").checked,
    contextMenu: $("contextMenu").checked,
  };
  await saveConfig(cfg);
  const msg = $("saveMsg");
  msg.textContent = "已保存";
  msg.className = "save-msg ok";
  setTimeout(() => (msg.textContent = ""), 2000);
}

init();
