importScripts("shared.js");

let contextMenuReady = false;

async function ensureContextMenu() {
  const cfg = await getConfig();
  if (contextMenuReady) return;
  await chrome.contextMenus.removeAll().catch(() => {});
  if (cfg.contextMenu) {
    chrome.contextMenus.create({
      id: "ds-translate-selection",
      title: "翻译选中文本",
      contexts: ["selection"],
    });
    chrome.contextMenus.create({
      id: "ds-translate-page",
      title: "翻译整个页面",
      contexts: ["page"],
    });
  }
  contextMenuReady = true;
}

chrome.runtime.onInstalled.addListener(() => {
  contextMenuReady = false;
  ensureContextMenu();
});
chrome.runtime.onStartup.addListener(() => {
  contextMenuReady = false;
  ensureContextMenu();
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    switch (msg.type) {
      case "translate": {
        const out = await translateText(msg.text);
        sendResponse({ ok: true, text: out });
        break;
      }
      case "translateCustom": {
        const out = await chatCompletion({ userContent: msg.text, config: msg.config });
        sendResponse({ ok: true, text: out.content.trim() });
        break;
      }
      case "translateChunk": {
        const map = await translateBatch(msg.chunk);
        sendResponse({ ok: true, map });
        break;
      }
      case "test": {
        const content = await testConnection(msg.config);
        sendResponse({ ok: true, text: content });
        break;
      }
      case "getConfig": {
        sendResponse({ ok: true, config: await getConfig() });
        break;
      }
      default:
        sendResponse({ ok: false, error: "未知消息类型" });
    }
  })().catch((err) => {
    sendResponse({ ok: false, error: err.message });
  });
  return true;
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  (async () => {
    if (info.menuItemId === "ds-translate-selection") {
      let selected = info.selectionText || "";
      if (!selected && tab) {
        const results = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => window.getSelection().toString(),
        }).catch(() => []);
        selected = (results && results[0] && results[0].result) || "";
      }
      if (!selected) return;
      chrome.tabs.sendMessage(tab.id, {
        type: "ds:selection-translate",
        text: selected,
      }).catch(() => {});
    } else if (info.menuItemId === "ds-translate-page") {
      chrome.tabs.sendMessage(tab.id, { type: "ds:page-translate" }).catch(() => {});
    }
  })();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.contextMenu || changes.apiKey || changes.model)) {
    contextMenuReady = false;
    ensureContextMenu();
  }
});
