# TubeFolders — Cartelle e filtri iscrizioni YouTube

🌐 **Lingue:** [English](../README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Português](README.pt.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · **Italiano** · [Türkçe](README.tr.md) · [Polski](README.pl.md) · [Українська](README.uk.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [简体中文](README.zh.md) · [हिन्दी](README.hi.md)

Estensione open-source per Google Chrome (Manifest V3) per organizzare le iscrizioni di YouTube in cartelle e sottocartelle, filtrare il feed Iscrizioni e le playlist, visualizzare i video recenti via RSS e mantenere tutti i dati in locale senza chiavi API.

---

## Struttura del progetto (dove si trova ogni file)

- `manifest.json` — Configurazione MV3, permessi e ordine di caricamento degli script.
- `src/background/service_worker.js` — Coda delle modifiche, Chrome Sync, allarmi (`tf_auto_sync`), menu contestuali e lettura RSS.
- `src/shared/` — `i18n.js` (14 lingue), `models.js` (schema dati, cartelle/sottocartelle, note, silenziamento, esportazione/importazione, controllo aggiornamenti), `youtubeParser.js` (parser YouTube e Atom RSS), `storage.js`.
- `src/content/` — Barra laterale Drag & Drop (`sidebar.js`), filtri feed/playlist e badge Home/Ricerca (`feedFilter.js`), selezione multipla in `/feed/channels` (`channelsPage.js`), pulsanti su pagine video/canale (`channelBadge.js`), menu a comparsa (`folderPicker.js`), scorciatoia `Alt+F` (`main.js`).
- `src/popup/` e `src/manager/` — Popup e Gestore a schermo intero; `_locales/` (15 lingue Chrome); `scripts/` (`validate.js`, `package.js`); `tests/` (test unitari); `docs/` (README tradotti).

## Dove vengono salvati i dati

1. **Archiviazione locale (`chrome.storage.local`)** sotto la chiave **`tubeFoldersState`**: `folders`, `channels`, `folderChannels`, `aliases`, `autoRules`, `settings` (`uiTheme`, lingua, `githubRepo`, filtri) e timestamp di sync. Chiave temporanea `tfSkipResetUntil` (12 s) per aprire una cartella specifica dal Popup/Gestore.
   - Percorsi Chrome su disco: Windows `%LOCALAPPDATA%\Google\Chrome\User Data\<Profile>\Local Extension Settings\<id>\`, macOS `~/Library/Application Support/Google/Chrome/<Profile>/Local Extension Settings/<id>/`, Linux `~/.config/google-chrome/<Profile>/Local Extension Settings/<id>/`.
2. **Chrome Sync opzionale (`chrome.storage.sync`)** sotto **`tfSyncMeta`** e **`tfSync_0`…`tfSync_<N>`** (cartelle, sottocartelle, assegnazioni, regole auto, canali silenziati, note e impostazioni principali).

## Backup e ripristino (cosa salvare e dove ripristinare)

| Formato | Dove esportare | File | Contenuto |
| :--- | :--- | :--- | :--- |
| **Backup JSON completo** | **Popup → Impostazioni → Esporta JSON** o **Gestore → Esporta JSON** | `tubefolders-backup.json` | Stato completo `tubeFoldersState` per backup e ripristino integrale. |
| **OPML** | **Popup / Gestore → Esporta OPML** | `tubefolders-subscriptions.opml` | Struttura OPML 2.0 con feed RSS di YouTube (`UC...`). |
| **CSV** | **Popup / Gestore → Esporta CSV** | `tubefolders-channels.csv` | Tabella UTF-8 BOM (`Channel Id, Channel Url, Channel Title, Folders, Muted, Note`). |

- **Dove ripristinare / importare**: Da **Popup → Impostazioni → Importa JSON** oppure **Gestore → Importa (JSON / PocketTube / CSV)** (supporta backup TubeFolders JSON, PocketTube JSON e Google Takeout `subscriptions.csv`), oppure tramite **Sincronizza con Chrome Sync** nelle impostazioni del Gestore.

## Installazione, aggiornamenti e test

- Scarica `TubeFolders-v*.zip` da GitHub Releases (oppure `git clone`), apri `chrome://extensions/`, attiva **Modalità sviluppatore** → **Carica estensione non pacchettizzata**.
- Aggiornamenti: **Impostazioni → Aggiornamenti da GitHub** (`owner/repo` → **Controlla aggiornamenti**) oppure `git pull` + **🔄** in `chrome://extensions/`.
- Comandi: `npm test`, `npm run validate`, `npm run package`. Licenza: [MIT](../LICENSE).

---

## Sostieni il progetto

Se TubeFolders ti aiuta a organizzare le iscrizioni di YouTube, puoi sostenere lo sviluppo:

- **BTC**: `bc1q67htlnx5xslwwch5dqr6fngsarsan03mhvqez4`
- **ETH (ETH)**: `0xC7Fc76915e8ffc8430278BFc743F562C088BaaF5`
- **USDT (TRX)**: `TPDjNpzajhWBLVFXhTPGByCttB8aUYJ323`
