# DeepSeek 翻译

基于 [DeepSeek API](https://api-docs.deepseek.com/) 的 Chrome 浏览器翻译扩展。支持划词翻译、右键翻译与整页翻译，界面为深色模式。

## 功能

- **划词翻译（按 T 键）**：选中文本后按键盘 `T` 键，立即在选中文字右侧弹出翻译气泡
- **右键菜单**：右键选中文本 →「翻译选中文本」；右键页面空白处 →「翻译整个页面」
- **整页翻译**：分块逐段翻译，进度实时显示；翻译完成后可随时在「原文 / 译文」间切换，无需重新翻译
- **翻译气泡**：可同时存在多个，按住标题栏可拖动到任意位置，仅点 × 手动关闭
- **深色模式**：弹窗、设置页、气泡、进度条统一深色主题
- **智能过滤**：整页翻译时自动跳过 URL、邮箱、纯数字，以及已是目标语言的文本，避免歧义与浪费

## 安装

### 方式一：加载源码（开发者模式）

1. 下载或克隆本仓库
2. 打开 Chrome，进入 `chrome://extensions`
3. 打开右上角「开发者模式」
4. 点击「加载已解压的扩展程序」，选择 `src/` 目录

### 方式二：打包 .crx

1. 安装依赖：`pip3 install cryptography`
2. 运行 `python3 tools/pack_crx.py` 生成 `dist/deepseek-translator.crx` 与扩展 ID
3. 打开 `chrome://extensions`，开启开发者模式，将 `.crx` 拖入页面即可安装

> 生成的 `deepseek-translator.pem` 是扩展的签名私钥，请务必妥善保管，不要提交到代码仓库。

## 配置

安装后点击浏览器工具栏的插件图标，进入「设置」页：

| 配置项 | 说明 |
| --- | --- |
| API Key | 在 [platform.deepseek.com](https://platform.deepseek.com/api_keys) 申请，仅保存在本机浏览器 |
| API 地址 | 默认 `https://api.deepseek.com`，可自定义 |
| 模型 | `deepseek-v4-flash`（快，推荐）/ `deepseek-v4-pro`（更强） |
| 源语言 / 目标语言 | 默认自动检测 → 简体中文 |
| 温度 | 0-2，越低翻译越稳定 |
| 深度思考模式 | 更慢更贵但翻译更精细（默认关闭） |
| 右键菜单 | 是否启用右键翻译菜单 |

## 使用

| 操作 | 说明 |
| --- | --- |
| 选中文本 → 按 `T` | 翻译选中文本 |
| 右键选中文本 → 翻译选中文本 | 同上 |
| 右键页面 → 翻译整个页面 | 整页翻译，顶栏可切换原文/译文、退出、收起 |
| 插件图标 | 手动输入文本翻译 |

## 开发

```
src/
├── manifest.json    # MV3 清单
├── background.js    # 后台 service worker（右键菜单、API 调用）
├── content.js       # 内容脚本（划词/气泡/整页翻译）
├── shared.js        # DeepSeek API 请求封装
├── popup.*          # 弹窗
├── options.*        # 设置页
└── icons/           # 插件图标
```

### 打包

```bash
python3 tools/gen_icons.py     # 重新生成图标（可选）
python3 tools/pack_crx.py      # 生成 dist/*.zip 和 *.crx
python3 tools/pack_crx.py --zip  # 仅生成 zip
```

## 隐私说明

- API Key 仅保存在你本机的 `chrome.storage.local`，不会上传到任何第三方
- 需要翻译的文本会发送给 DeepSeek API 用于翻译
- 本项目没有任何统计、埋点或远程代码

## License

[MIT](LICENSE)
