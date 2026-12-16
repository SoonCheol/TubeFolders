# TubeFolders — YouTube 订阅文件夹与动态筛选扩展

🌐 **语言：** [English](../README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Português](README.pt.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Italiano](README.it.md) · [Türkçe](README.tr.md) · [Polski](README.pl.md) · [Українська](README.uk.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · **简体中文** · [हिन्दी](README.hi.md)

一款开源 Google Chrome 扩展程序（Manifest V3），无需 API 密钥与外部服务器，帮助您用多级文件夹整理 YouTube 订阅、筛选订阅动态和播放列表、通过 RSS 预览最新视频并完全在本地管理数据。

---

## 项目结构（文件位置说明）

- `manifest.json` — Chrome MV3 配置、权限声明和内容脚本加载顺序。
- `src/background/service_worker.js` — 序列化状态写入、Chrome Sync 同步、定时同步（`tf_auto_sync`）、右键菜单与 RSS 拉取。
- `src/shared/` — `i18n.js`（14 种语言）、`models.js`（数据结构、目录/子目录、备注、屏蔽、导入/导出、版本更新检测）、`youtubeParser.js`（YouTube 会话与 Atom RSS 解析）、`storage.js`。
- `src/content/` — 左侧栏与拖拽排序（`sidebar.js`）、订阅/播放列表筛选及首页/搜索页标签（`feedFilter.js`）、`/feed/channels` 批量管理（`channelsPage.js`）、视频/频道页按钮（`channelBadge.js`）、浮动选择器（`folderPicker.js`）、快捷键 `Alt+F`（`main.js`）。
- `src/popup/` 与 `src/manager/` — 弹窗和全屏管理器；`_locales/`（15 个 Chrome 语言包）；`scripts/`（`validate.js`、`package.js`）；`tests/`（单元测试）；`docs/`（多语言 README）。

## 数据保存在哪里

1. **本地存储（`chrome.storage.local`）** 中的 **`tubeFoldersState`** 键：保存 `folders`、`channels`、`folderChannels`、`aliases`、`autoRules`、`settings`（主题 `dark`/`light`/`auto`、语言、`githubRepo`、筛选选项）以及同步时间戳。从弹窗或管理器直接打开某个文件夹的动态时，会写入有效期 12 秒的临时键 `tfSkipResetUntil`。
   - 浏览器磁盘目录：Windows `%LOCALAPPDATA%\Google\Chrome\User Data\<Profile>\Local Extension Settings\<id>\`，macOS `~/Library/Application Support/Google/Chrome/<Profile>/Local Extension Settings/<id>/`，Linux `~/.config/google-chrome/<Profile>/Local Extension Settings/<id>/`。
2. **可选的 Chrome 账号同步（`chrome.storage.sync`）** 中的 **`tfSyncMeta`** 与 **`tfSync_0`…`tfSync_<N>`** 键（文件夹层级、频道归属、自动规则、屏蔽状态、备注及核心偏好设置）。

## 可以备份什么以及如何恢复

| 格式 | 导出位置 | 文件名 | 包含内容 |
| :--- | :--- | :--- | :--- |
| **完整 JSON 备份** | **弹窗 → 设置 → 导出 JSON** 或 **管理器 → 导出 JSON** | `tubefolders-backup.json` | 完整状态 `tubeFoldersState`（用于完整备份和跨浏览器迁移恢复）。 |
| **OPML** | **弹窗 / 管理器 → 导出 OPML** | `tubefolders-subscriptions.opml` | 包含 YouTube RSS 地址（`UC...`）的 OPML 2.0 文件夹树。 |
| **CSV** | **弹窗 / 管理器 → 导出 CSV** | `tubefolders-channels.csv` | UTF-8 BOM 表格（`Channel Id, Channel Url, Channel Title, Folders, Muted, Note`）。 |

- **恢复与导入入口**：**弹窗 → 设置 → 导入 JSON** 或 **管理器 → 导入 (JSON / PocketTube / CSV)**（支持 TubeFolders JSON 备份、PocketTube JSON 及 Google Takeout `subscriptions.csv`），也可在管理器设置中点击 **立即同步到 Chrome Sync** 恢复云端配置。

## 安装、从 GitHub 更新与测试

- 从 GitHub Releases 下载 `TubeFolders-v*.zip` 并解压（或执行 `git clone`），打开 `chrome://extensions/` 开启 **开发者模式** → **加载已解压的扩展程序**。
- 检查更新：**设置 → GitHub 更新**（填写 `owner/repo` → **检查更新**）或执行 `git pull` 后在 `chrome://extensions/` 点击 **🔄**。
- 脚本命令：`npm test`、`npm run validate`、`npm run package`。开源协议：[MIT](../LICENSE)。

---

## 支持项目开发

如果 TubeFolders 对您整理 YouTube 订阅有所帮助，欢迎支持项目持续开发：

- **BTC**：`bc1q67htlnx5xslwwch5dqr6fngsarsan03mhvqez4`
- **ETH (ETH)**：`0xC7Fc76915e8ffc8430278BFc743F562C088BaaF5`
- **USDT (TRX)**：`TPDjNpzajhWBLVFXhTPGByCttB8aUYJ323`
