# TubeFolders — YouTube-Abo-Ordner & Feed-Filter

🌐 **Sprachen:** [English](../README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Português](README.pt.md) · **Deutsch** · [Français](README.fr.md) · [Italiano](README.it.md) · [Türkçe](README.tr.md) · [Polski](README.pl.md) · [Українська](README.uk.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [简体中文](README.zh.md) · [हिन्दी](README.hi.md)

Open-Source-Erweiterung für Google Chrome (Manifest V3) zum Organisieren von YouTube-Abos in Ordnern und Unterordnern, Filtern des Abo-Feeds und von Playlists, Lesen neuer Videos per RSS und vollständiger lokaler Datenhaltung ohne API-Keys.

---

## Projektstruktur (Wo liegt was?)

- `manifest.json` — Chrome-MV3-Konfiguration, Berechtigungen und Skriptladereihenfolge.
- `src/background/service_worker.js` — serialisierte Speicheroperationen, Chrome Sync, Auto-Sync-Alarme (`tf_auto_sync`), Kontextmenüs und RSS-Abruf.
- `src/shared/` — `i18n.js` (14 Sprachen), `models.js` (Datenmodell, Ordner/Unterordner, Notizen, Stummschaltung, Export/Import, Update-Prüfung), `youtubeParser.js` (YouTube- & Atom-RSS-Parser), `storage.js`.
- `src/content/` — Seitenleiste mit Drag & Drop (`sidebar.js`), Feed-/Playlist-Filter & Startseite-/Suche-Badges (`feedFilter.js`), Mehrfachauswahl auf `/feed/channels` (`channelsPage.js`), Video-/Kanalseiten-Badges (`channelBadge.js`), Ordnerauswahl (`folderPicker.js`), Shortcut `Alt+F` (`main.js`).
- `src/popup/` & `src/manager/` — Popup- und Vollbild-Manager (`html/js/css`); `_locales/` (15 Chrome-Sprachpakete); `scripts/` (`validate.js`, `package.js`); `tests/` (Unit-Tests); `docs/` (übersetzte READMEs).

## Wo werden Daten gespeichert?

1. **Lokal (`chrome.storage.local`)** unter dem Schlüssel **`tubeFoldersState`**: `folders`, `channels`, `folderChannels`, `aliases`, `autoRules`, `settings` (`uiTheme`, Sprache, `githubRepo`, Filter) und Sync-Zeitstempel. Kurzzeitiger Schlüssel `tfSkipResetUntil` (12 Sek.) beim direkten Öffnen eines Ordners aus Popup/Manager.
   - Chrome-Profilordner auf der Festplatte: Windows `%LOCALAPPDATA%\Google\Chrome\User Data\<Profile>\Local Extension Settings\<id>\`, macOS `~/Library/Application Support/Google/Chrome/<Profile>/Local Extension Settings/<id>/`, Linux `~/.config/google-chrome/<Profile>/Local Extension Settings/<id>/`.
2. **Optional via Chrome Sync (`chrome.storage.sync`)** unter **`tfSyncMeta`** und **`tfSync_0`…`tfSync_<N>`** (Ordnerbaum, Kanal-Zuordnungen, Auto-Regeln, Stummschaltungen, Notizen und zentrale Filter-Einstellungen).

## Backup & Wiederherstellung (Was sichern und wo einspielen?)

| Format | Wo exportieren? | Datei | Inhalt |
| :--- | :--- | :--- | :--- |
| **JSON-Vollbackup** | **Popup → Einstellungen → JSON exportieren** oder **Manager → JSON exportieren** | `tubefolders-backup.json` | Kompletter Zustand `tubeFoldersState` für vollständige Sicherung und Wiederherstellung. |
| **OPML** | **Popup / Manager → OPML exportieren** | `tubefolders-subscriptions.opml` | OPML-2.0-Ordnerbaum mit YouTube-RSS-Feeds (`UC...`). |
| **CSV** | **Popup / Manager → CSV exportieren** | `tubefolders-channels.csv` | UTF-8-BOM-Tabelle (`Channel Id, Channel Url, Channel Title, Folders, Muted, Note`). |

- **Wo wiederherstellen / importieren?**: Über **Popup → Einstellungen → JSON importieren** oder **Manager → Import (JSON / PocketTube / CSV)** (unterstützt TubeFolders JSON, PocketTube JSON und Google Takeout `subscriptions.csv`) sowie im Manager-Einstellungsdialog per **Jetzt mit Chrome Sync abgleichen**.

## Installation, Updates & Entwicklung

- `TubeFolders-v*.zip` aus den GitHub Releases laden oder klonen (`git clone`), `chrome://extensions/` öffnen, **Entwicklermodus** aktivieren → **Entpackte Erweiterung laden**.
- Updates: **Einstellungen → GitHub-Updates** (`owner/repo` eingeben → **Nach Updates suchen**) oder `git pull` + **🔄** in `chrome://extensions/`.
- Befehle: `npm test`, `npm run validate`, `npm run package`. Lizenz: [MIT](../LICENSE).

---

## Projekt unterstützen

Wenn TubeFolders dir hilft, deine YouTube-Abos zu organisieren, kannst du die Weiterentwicklung unterstützen:

- **BTC**: `bc1q67htlnx5xslwwch5dqr6fngsarsan03mhvqez4`
- **ETH (ETH)**: `0xC7Fc76915e8ffc8430278BFc743F562C088BaaF5`
- **USDT (TRX)**: `TPDjNpzajhWBLVFXhTPGByCttB8aUYJ323`
