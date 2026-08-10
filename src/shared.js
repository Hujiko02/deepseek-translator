const DEEPSEEK_DEFAULTS = {
  apiKey: "",
  baseUrl: "https://api.deepseek.com",
  model: "deepseek-v4-flash",
  targetLang: "zh-CN",
  sourceLang: "auto",
  temperature: 0.3,
  thinking: false,
  contextMenu: true,
  maxChunkChars: 1500,
};

const LANG_NAMES = {
  auto: "自动检测",
  "zh-CN": "简体中文",
  "zh-TW": "繁体中文",
  en: "英语",
  ja: "日语",
  ko: "韩语",
  fr: "法语",
  de: "德语",
  es: "西班牙语",
  ru: "俄语",
  it: "意大利语",
  pt: "葡萄牙语",
  ar: "阿拉伯语",
};

async function getConfig() {
  const stored = await chrome.storage.local.get(DEEPSEEK_DEFAULTS);
  return { ...DEEPSEEK_DEFAULTS, ...stored };
}

async function saveConfig(partial) {
  await chrome.storage.local.set(partial);
}

function buildSystemPrompt(sourceLang, targetLang) {
  const srcName = LANG_NAMES[sourceLang] || sourceLang;
  const tgtName = LANG_NAMES[targetLang] || targetLang;
  const srcPart = sourceLang === "auto" ? "" : `原文语言为${srcName}。`;
  return (
    `你是一名专业翻译。请将给定的文本翻译成${tgtName}。${srcPart}` +
    `只输出译文本身，不要添加任何解释、注释、引号或原文。` +
    `如果是 JSON 模式，则输出 {"translations": {"<原文标识>": "<译文>", ...}} 格式，key 必须原样保留。`
  );
}

function buildMessages(prompt, userContent, jsonMode) {
  const messages = [{ role: "system", content: prompt }];
  if (jsonMode) {
    messages.push({
      role: "user",
      content:
        `请以 JSON 模式翻译下面用 <ds-t> 标记分隔的多段文本。` +
        `每段用 <t id="段ID">原文</t> 标记包裹。输出格式：{"translations": {"段ID": "译文", ...}}。\n\n` +
        userContent,
    });
  } else {
    messages.push({ role: "user", content: userContent });
  }
  return messages;
}

async function chatCompletion({ userContent, jsonMode = false, signal, config: configOverride } = {}) {
  const cfg = configOverride ? { ...DEEPSEEK_DEFAULTS, ...(await getConfig()), ...configOverride } : await getConfig();
  if (!cfg.apiKey) {
    throw new Error("尚未设置 API Key，请在设置页填写 DeepSeek API Key。");
  }
  const prompt = buildSystemPrompt(cfg.sourceLang, cfg.targetLang);
  const body = {
    model: cfg.model,
    messages: buildMessages(prompt, userContent, jsonMode),
    temperature: cfg.temperature,
    stream: false,
    thinking: { type: cfg.thinking ? "enabled" : "disabled" },
  };
  if (jsonMode) {
    body.response_format = { type: "json_object" };
  }
  const resp = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify(body),
    signal,
  });
  let data = null;
  try {
    data = await resp.json();
  } catch (e) {
    data = null;
  }
  if (!resp.ok) {
    const msg = data && data.error && data.error.message
      ? data.error.message
      : `HTTP ${resp.status} ${resp.statusText}`;
    const err = new Error(msg);
    err.status = resp.status;
    throw err;
  }
  const content = data.choices && data.choices[0] && data.choices[0].message
    ? data.choices[0].message.content
    : "";
  return { content, raw: data };
}

async function testConnection(configOverride) {
  const result = await chatCompletion({ userContent: "ping", config: configOverride });
  return result.content;
}

async function translateText(text) {
  const result = await chatCompletion({ userContent: text });
  return result.content.trim();
}

async function translateBatch(segments, onProgress) {
  const cfg = await getConfig();
  const chunks = [];
  let cur = [];
  let curLen = 0;
  for (const seg of segments) {
    const len = seg.text.length;
    if (cur.length && curLen + len > cfg.maxChunkChars) {
      chunks.push(cur);
      cur = [];
      curLen = 0;
    }
    cur.push(seg);
    curLen += len;
  }
  if (cur.length) chunks.push(cur);

  const out = {};
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const inner = chunk
      .map((s) => `<t id="${s.id}">${s.text}</t>`)
      .join("\n");
    const result = await chatCompletion({ userContent: inner, jsonMode: true });
    let parsed = {};
    try {
      const trimmed = result.content.trim();
      const start = trimmed.indexOf("{");
      const end = trimmed.lastIndexOf("}");
      if (start >= 0 && end > start) {
        parsed = JSON.parse(trimmed.slice(start, end + 1));
      }
    } catch (e) {
      parsed = {};
    }
    const map = (parsed.translations) || parsed || {};
    for (const seg of chunk) {
      const t = map[seg.id];
      if (typeof t === "string" && t.length) {
        out[seg.id] = t;
      } else {
        out[seg.id] = seg.text;
      }
    }
    if (onProgress) {
      onProgress({ done: i + 1, total: chunks.length });
    }
  }
  return out;
}
