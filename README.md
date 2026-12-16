# TubeFolders — YouTube Subscription Folders & Feed Organizer

🌐 **Languages:** **English** · [Русский](docs/README.ru.md) · [Español](docs/README.es.md) · [Português](docs/README.pt.md) · [Deutsch](docs/README.de.md) · [Français](docs/README.fr.md) · [Italiano](docs/README.it.md) · [Türkçe](docs/README.tr.md) · [Polski](docs/README.pl.md) · [Українська](docs/README.uk.md) · [日本語](docs/README.ja.md) · [한국어](docs/README.ko.md) · [简体中文](docs/README.zh.md) · [हिन्दी](docs/README.hi.md)

Open-source Google Chrome extension (Manifest V3) for organizing YouTube subscriptions into folders and nested subfolders, filtering your subscription and playlist feeds, tracking channel activity via RSS, and keeping full local control over your data without API keys or external servers.

---

## Features

- **Local-first & zero API keys** — runs entirely inside your browser using your active YouTube session and official public YouTube RSS feeds.
- **Folders & nested subfolders (`parentId`)** — group subscriptions inside YouTube's left sidebar, choose from 48 preset emojis or type any custom emoji, and pick from 20 color presets or any custom hex color (`<input type="color">`).
- **Drag & Drop + hotkeys** — drag channels onto sidebar folders or inside the Manager board; press `Alt + F` on watch or channel pages to open the folder picker; sort unsorted channels rapidly using Speed Sort (`1–9` to assign, `Space` to skip, `Z` to undo, `N` for a new folder).
- **Feed & Playlist filters (`/feed/subscriptions` & `/playlist`)** — filter by folder (with unwatched loaded counters and subfolder rollups), duration (`< 5 min`, `5–20 min`, `> 20 min`), **Hide Shorts**, **Hide Live**, **Hide watched**, mute noisy channels in general feeds, and queue up to 50 filtered videos via **Play all** (`/watch_videos?video_ids=...`).
- **Home (`/`) & Search (`/results`) folder badges** — optionally display folder pills directly below channel titles across discovery pages.
- **RSS video viewer & Inactive > 6m scanner** — preview latest uploads for any folder via YouTube Atom feeds (`videos.xml?channel_id=UC...`) inside the Manager and find channels with no uploads in over 6 months.
- **Notes, Mute, Auto-rules & Starter folders** — attach personal notes to channels, mute channels from general feeds, create preset folders in 1 click, and auto-assign new subscriptions using keyword rules.
- **Themes & 14 UI languages** — Dark, Light, and Auto themes (`color-scheme` + live `prefers-color-scheme` listener) with automatic browser locale detection on first install.

---

## Project Structure (Where Everything Lives)

```text
TubeFolders/
├── manifest.json                 # Chrome MV3 manifest, permissions, and content script order
├── package.json                  # Zero-dependency npm test / validate / package scripts
├── LICENSE                       # MIT License
├── README.md                     # Main documentation (English)
├── docs/                         # Translated documentation (README.<lang>.md)
├── assets/                       # Extension icons (16px, 32px, 48px, 128px)
├── _locales/                     # Browser-localized manifest strings across 15 locales
│   ├── de/ ... zh_CN/            # messages.json (extName, extDescription)
├── scripts/
│   ├── validate.js               # Validates manifest refs, _locales JSON, JS syntax, CSP rules
│   └── package.js                # Builds clean runtime ZIP archive into dist/TubeFolders-v<ver>.zip
├── tests/
│   ├── models.test.js            # Unit tests for folders, subfolders, sync, exports, semver, state
│   ├── youtubeParser.test.js     # Unit tests for YouTube JSON/continuation & RSS XML parsing
│   ├── i18n.test.js              # Parity, placeholder, and _locales checks across all 14 languages
│   └── domUtils.test.js          # Unit tests for video ID extraction & duration parsing
└── src/
    ├── background/
    │   └── service_worker.js     # Serialized mutations, Chrome Sync chunks, alarms, context menus, RSS fetch
    ├── shared/
    │   ├── i18n.js               # 14-language dictionary (DICT) and translation helpers
    │   ├── models.js             # State schema, CRUD, tree/filter lookups, export/import, sync & update utils
    │   ├── youtubeParser.js      # Active-session YouTube parser & RSS XML fetcher/parser
    │   └── storage.js            # Client storage/messaging API & GitHub release update checker
    ├── content/
    │   ├── domUtils.js           # Trusted-Types-safe DOM builder & YouTube helpers
    │   ├── folderPicker.js       # Floating picker popover (folders, subfolders, notes, mute)
    │   ├── sidebar.js            # YouTube left guide sidebar integration & Drag & Drop
    │   ├── feedFilter.js         # Subscriptions, Playlist filter bars & Home/Search channel badges
    │   ├── channelsPage.js       # Bulk multi-select toolbar on youtube.com/feed/channels
    │   ├── channelBadge.js       # Watch & channel page badges + auto-open picker on subscribe
    │   ├── main.js               # SPA navigation watcher, DOM observer & Alt+F shortcut
    │   └── content.css           # Injected YouTube styles (light/dark via html[dark])
    ├── popup/                    # Compact toolbar popup (popup.html, popup.js, popup.css)
    └── manager/                  # Full-page organizer & tools (manager.html, manager.js, manager.css)
```

---

## Where Data Is Saved

### 1. Local Storage (`chrome.storage.local`)

All extension data is stored locally under key **`tubeFoldersState`**:

- **`folders`**: folder IDs, names, hex colors, emoji icons, `parentId`, sort `order`, `createdAt`.
- **`channels`**: canonical keys (`UC...` channel ID or `@handle` / custom path), titles, avatar URLs, handles, YouTube URLs, `subscribed` status, `firstSeenAt`, `updatedAt`, `lastVideoAt`, `muted`, `note`.
- **`folderChannels`**: mapping of `folderId` → list of channel keys.
- **`aliases`**: mapping from legacy handles/custom paths to canonical `UC...` IDs.
- **`autoRules`**: keyword sorting rules for unsorted channels.
- **`settings`**: UI language, `uiTheme` (`dark` | `light` | `auto`), feed/playlist/badge toggles, `multiFolderMode`, `autoSyncIntervalHours`, `cloudSyncEnabled`, `githubRepo`, `activeFilterFolderId`.
- **Sync timestamps**: `lastSyncAt`, `lastSyncError`, `cloudUpdatedAt`.

A temporary key **`tfSkipResetUntil`** is briefly written (`chrome.storage.local`) for 12 seconds when jumping to `/feed/subscriptions` for a specific folder from the Popup or Manager so `resetFilterOnVisit` does not immediately clear your chosen folder.

**Physical Chrome profile folders on disk** (managed internally by Chromium):
- **Windows**: `%LOCALAPPDATA%\Google\Chrome\User Data\<Profile>\Local Extension Settings\<extension-id>\`
- **macOS**: `~/Library/Application Support/Google/Chrome/<Profile>/Local Extension Settings/<extension-id>/`
- **Linux**: `~/.config/google-chrome/<Profile>/Local Extension Settings/<extension-id>/`

> Uninstalling an extension from `chrome://extensions/` deletes its `chrome.storage.local` folder permanently — always export a JSON backup before removing the extension.

### 2. Optional Cross-Device Sync (`chrome.storage.sync`)

When **Sync folders across devices (Chrome Sync)** (`cloudSyncEnabled`) is turned on in Settings (or triggered manually in **Manager → Settings → Sync with Chrome account now**), a compact payload is split into chunks and saved to your signed-in Chrome profile under:

- **`tfSyncMeta`**: chunk metadata (`{ v: 1, ts, chunks }`).
- **`tfSync_0` … `tfSync_<N>`**: UTF-8 safe JSON chunks (up to 5,500 bytes per key, 90,000 bytes total limit).

**What Chrome Sync synchronizes**: folder hierarchy (names, colors, icons, order, `parentId`), folder-channel memberships, `autoRules`, `muted` channel flags, `notes`, and core behavior flags (`multiFolderMode`, `hideFolderedInSidebar`, `hideShortsInFeed`, `hideWatchedInFeed`, `hideLiveAndPremieres`, `hideMutedInFeed`, `resetFilterOnVisit`). Heavy cached channel metadata (titles, avatars) stays local per device to stay within Chrome Sync quotas.

---

## Backup & Export (What Can Be Backed Up and Where)

| Format | Where to export | Extension / File | What is included |
| :--- | :--- | :--- | :--- |
| **Full JSON Backup** | **Popup → Settings → Export JSON**<br>**Manager → Top Bar → Export JSON** | `tubefolders-backup.json` | Complete `tubeFoldersState`: folders, subfolders, all channel records (titles, URLs, avatars, `UC...` IDs), folder memberships, notes, mutes, auto-rules, and settings. **Use this for full backup and restore.** |
| **OPML Feed Tree** | **Popup → Settings → Export OPML**<br>**Manager → Top Bar → Export OPML** | `tubefolders-subscriptions.opml` | Standard OPML 2.0 XML preserving nested folder `<outline>` hierarchy and YouTube RSS URLs (`feeds/videos.xml?channel_id=UC...`) for external RSS readers. Includes channels with resolved `UC...` IDs. |
| **CSV Spreadsheet** | **Popup → Settings → Export CSV**<br>**Manager → Top Bar → Export CSV** | `tubefolders-channels.csv` | UTF-8 BOM table with columns: `Channel Id`, `Channel Url`, `Channel Title`, `Folders`, `Muted`, `Note`. Opens cleanly in Excel, Google Sheets, or LibreOffice. |

---

## Restore & Import (Where to Restore Data)

You can restore backups or migrate from other tools using either:
- **Popup → Settings → Import JSON** (file picker accepts `.json` and `.csv`), or
- **Manager → Top Bar → Import (JSON / PocketTube / CSV)**.

Supported sources:
1. **TubeFolders JSON (`tubefolders-backup.json`)** — restores your complete folder tree, subfolders, channels, notes, muted channels, auto-rules, and settings.
2. **PocketTube JSON export** — imports groups/folders and custom icons (`ytsub_icons`), merging them with any existing channels.
3. **Google Takeout (`subscriptions.csv`)** — imports subscribed channels into your list so you can sort them without touching existing folders.
4. **Chrome Sync recovery** — on a new PC/browser signed into the same Chrome Google account, open **Manager → Settings → Sync folders across devices (Chrome Sync)** and click **Sync with Chrome account now** to pull your latest cloud snapshot (`tfSyncMeta` / `tfSync_*`).

---

## Installation in Google Chrome

1. Download the latest `TubeFolders-v*.zip` from **GitHub Releases** and extract it to a permanent folder (or clone this repository with `git clone`).
2. Open **`chrome://extensions/`** in Google Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the folder containing `manifest.json`.
5. Visit `https://www.youtube.com` while signed in — TubeFolders syncs subscriptions automatically, or click the extension icon → **🔄 Sync subscriptions**.

---

## Updating from GitHub

Chrome restricts silent background auto-updates for locally unpacked folders and external `.crx` files outside the Chrome Web Store, so TubeFolders supports two simple update flows:

1. **Built-in GitHub Release checker**:
   - Open **Settings → GitHub updates** (available in both **Popup** and **Manager**).
   - Enter the repository slug (`owner/repo`) and click **Check for updates** (Chrome will ask permission for `https://api.github.com/*` on click).
   - If a newer version tag is available, click **Download ZIP**, extract the new files over your extension folder, and click **🔄 Reload** in `chrome://extensions/`. Your local `chrome.storage.local` data remains intact.
2. **Via Git**:
   - Run `git pull` inside the repository folder and click **🔄 Reload** in `chrome://extensions/`.

> For forks: you can pre-configure your repository slug in `DEFAULT_SETTINGS.githubRepo` inside [`src/shared/models.js`](src/shared/models.js).

---

## Development, Validation & Packaging

Requires Node.js 20+ with zero external npm dependencies:

```bash
npm test       # Run all unit test suites (node --test tests/*.test.js)
npm run validate  # Verify manifest references, _locales JSON, JS syntax & CSP safety
npm run package   # Build runtime release archive dist/TubeFolders-v<version>.zip
```

Pushing a tag matching `v*` (e.g., `v1.0.0`) triggers [`.github/workflows/release.yml`](.github/workflows/release.yml) to run tests, validate, and attach the `.zip` archive to the GitHub Release automatically.

---

## License

Released under the [MIT License](LICENSE).

---

## Support the Project

If TubeFolders saves you time organizing your YouTube subscriptions, you can support further development:

- **BTC**: `bc1q67htlnx5xslwwch5dqr6fngsarsan03mhvqez4`
- **ETH (ETH)**: `0xC7Fc76915e8ffc8430278BFc743F562C088BaaF5`
- **USDT (TRX)**: `TPDjNpzajhWBLVFXhTPGByCttB8aUYJ323`
