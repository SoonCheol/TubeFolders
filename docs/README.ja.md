# TubeFolders — YouTube 登録チャンネルフォルダ＆フィード整理ツール

🌐 **言語:** [English](../README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Português](README.pt.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Italiano](README.it.md) · [Türkçe](README.tr.md) · [Polski](README.pl.md) · [Українська](README.uk.md) · **日本語** · [한국어](README.ko.md) · [简体中文](README.zh.md) · [हिन्दी](README.hi.md)

YouTube の登録チャンネルをフォルダやサブフォルダに整理し、登録チャンネルフィードや再生リストを絞り込み、RSS で最新動画を確認できるオープンソースの Google Chrome 拡張機能（Manifest V3）です。API キーや外部サーバーは不要で、データはすべてローカルで管理できます。

---

## プロジェクト構成（ファイルの配置場所）

- `manifest.json` — Chrome MV3 設定、権限、スクリプト読み込み順。
- `src/background/service_worker.js` — 排他的な状態更新、Chrome Sync、定期同期アラーム（`tf_auto_sync`）、右クリックメニュー、RSS 取得。
- `src/shared/` — `i18n.js`（14言語対応）、`models.js`（データ構造・階層・メモ・ミュート・インポート/エクスポート・更新判定）、`youtubeParser.js`（YouTube / Atom RSS パーサー）、`storage.js`。
- `src/content/` — 左サイドバーのドラッグ＆ドロップ（`sidebar.js`）、フィード・再生リストの絞り込みとホーム/検索バッジ（`feedFilter.js`）、`/feed/channels` 一括操作（`channelsPage.js`）、動画・チャンネルページのボタン（`channelBadge.js`）、フォルダ選択ポップオーバー（`folderPicker.js`）、ショートカット `Alt+F`（`main.js`）。
- `src/popup/` & `src/manager/` — ポップアップ画面とフルスクリーン管理画面；`_locales/`（15ロケール）；`scripts/`（`validate.js`, `package.js`）；`tests/`（単体テスト）；`docs/`（各言語版 README）。

## データの保存先

1. **ローカルストレージ（`chrome.storage.local`）** のキー **`tubeFoldersState`**: `folders`、`channels`、`folderChannels`、`aliases`、`autoRules`、`settings`（テーマ `dark`/`light`/`auto`、言語、`githubRepo`、各種フィルター）および同期時刻を保存。特定のフォルダへ直接移動する際の一時キー `tfSkipResetUntil`（12秒間）も使用します。
   - ディスク上の Chrome プロファイルパス: Windows `%LOCALAPPDATA%\Google\Chrome\User Data\<Profile>\Local Extension Settings\<id>\`、macOS `~/Library/Application Support/Google/Chrome/<Profile>/Local Extension Settings/<id>/`、Linux `~/.config/google-chrome/<Profile>/Local Extension Settings/<id>/`。
2. **任意の Chrome Sync（`chrome.storage.sync`）** のキー **`tfSyncMeta`** と **`tfSync_0`…`tfSync_<N>`**（フォルダ階層、割り当て、自動ルール、ミュート設定、メモ、主要設定）。

## バックアップ対象と復元方法

| 形式 | エクスポート場所 | ファイル名 | 内容 |
| :--- | :--- | :--- | :--- |
| **完全 JSON バックアップ** | **Popup → 設定 → JSON エクスポート** または **マネージャー → JSON エクスポート** | `tubefolders-backup.json` | すべての状態 `tubeFoldersState`（完全な復元・移行用）。 |
| **OPML** | **Popup / マネージャー → OPML エクスポート** | `tubefolders-subscriptions.opml` | YouTube RSS URL（`UC...`）付きの OPML 2.0 フォルダツリー。 |
| **CSV** | **Popup / マネージャー → CSV エクスポート** | `tubefolders-channels.csv` | UTF-8 BOM 表（`Channel Id, Channel Url, Channel Title, Folders, Muted, Note`）。 |

- **復元 / インポート場所**: **Popup → 設定 → JSON インポート** または **マネージャー → インポート (JSON / PocketTube / CSV)**（TubeFolders JSON バックアップ、PocketTube JSON、Google Takeout `subscriptions.csv` に対応）、またはマネージャー設定の **今すぐ Chrome Sync で同期** ボタンから復元できます。

## インストール・更新・テスト

- GitHub Releases から `TubeFolders-v*.zip` をダウンロードして展開（または `git clone`）、`chrome://extensions/` を開き **デベロッパー モード** → **パッケージ化されていない拡張機能を読み込む**。
- 更新: **設定 → GitHub アップデート**（`owner/repo` を入力 → **更新を確認**）または `git pull` 後に `chrome://extensions/` で **🔄**。
- コマンド: `npm test`、`npm run validate`、`npm run package`。ライセンス: [MIT](../LICENSE)。

---

## プロジェクトを支援

TubeFolders が YouTube 登録チャンネルの整理に役立っている場合は、開発を支援できます：

- **BTC**: `bc1q67htlnx5xslwwch5dqr6fngsarsan03mhvqez4`
- **ETH (ETH)**: `0xC7Fc76915e8ffc8430278BFc743F562C088BaaF5`
- **USDT (TRX)**: `TPDjNpzajhWBLVFXhTPGByCttB8aUYJ323`
