# TubeFolders — Foldery i filtry subskrypcji YouTube

🌐 **Języki:** [English](../README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Português](README.pt.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Italiano](README.it.md) · [Türkçe](README.tr.md) · **Polski** · [Українська](README.uk.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [简体中文](README.zh.md) · [हिन्दी](README.hi.md)

Otwartoźródłowe rozszerzenie do Google Chrome (Manifest V3) do organizowania subskrypcji YouTube w foldery i podfoldery, filtrowania karty Subskrypcje i playlist, podglądu filmów przez RSS oraz pełnego lokalnego zarządzania danymi bez kluczy API.

---

## Struktura projektu (gdzie co się znajduje)

- `manifest.json` — konfiguracja Chrome MV3, uprawnienia i kolejność skryptów.
- `src/background/service_worker.js` — zserializowane zapisy, Chrome Sync, alarmy (`tf_auto_sync`), menu kontekstowe i pobieranie RSS.
- `src/shared/` — `i18n.js` (14 języków), `models.js` (schemat stanu, foldery/podfoldery, wyciszenie, notatki, eksport/import, weryfikacja aktualizacji), `youtubeParser.js` (parser sesji YouTube i Atom RSS), `storage.js`.
- `src/content/` — integracja z paskiem bocznym (`sidebar.js`), filtry subskrypcji/playlist oraz plakietki na stronie głównej i w wyszukiwarce (`feedFilter.js`), masowe zaznaczanie na `/feed/channels` (`channelsPage.js`), przyciski na stronach kanałów/filmów (`channelBadge.js`), okno wyboru folderu (`folderPicker.js`), skrót `Alt+F` (`main.js`).
- `src/popup/` i `src/manager/` — kompaktowy Popup oraz pełnoekranowy Menedżer; `_locales/` (15 lokalizacji Chrome); `scripts/` (`validate.js`, `package.js`); `tests/` (testy jednostkowe); `docs/` (tłumaczenia dokumentacji).

## Gdzie zapisywane są dane

1. **Lokalnie (`chrome.storage.local`)** pod kluczem **`tubeFoldersState`**: `folders`, `channels`, `folderChannels`, `aliases`, `autoRules`, `settings` (motyw `dark`/`light`/`auto`, język, `githubRepo`, filtry) i znaczniki czasu. Klucz pomocniczy `tfSkipResetUntil` (12 s) chroni wybrany filtr przy otwieraniu karty z Popup/Menedżera.
   - Ścieżki profilu Chrome na dysku: Windows `%LOCALAPPDATA%\Google\Chrome\User Data\<Profile>\Local Extension Settings\<id>\`, macOS `~/Library/Application Support/Google/Chrome/<Profile>/Local Extension Settings/<id>/`, Linux `~/.config/google-chrome/<Profile>/Local Extension Settings/<id>/`.
2. **Opcjonalnie w Chrome Sync (`chrome.storage.sync`)** pod kluczami **`tfSyncMeta`** i **`tfSync_0`…`tfSync_<N>`** (foldery, podfoldery, przypisania kanałów, reguły, wyciszone kanały, notatki i główne ustawienia).

## Co można zapisać i gdzie przywrócić kopię

| Format | Gdzie wyeksportować | Plik | Zawartość |
| :--- | :--- | :--- | :--- |
| **Pełna kopia JSON** | **Popup → Ustawienia → Eksport JSON** lub **Menedżer → Eksport JSON** | `tubefolders-backup.json` | Pełny obiekt `tubeFoldersState` (foldery, podfoldery, kanały, notatki, wyciszenia, reguły, ustawienia). |
| **OPML** | **Popup / Menedżer → Eksport OPML** | `tubefolders-subscriptions.opml` | Drzewo folderów OPML 2.0 z linkami RSS (`UC...`). |
| **CSV** | **Popup / Menedżer → Eksport CSV** | `tubefolders-channels.csv` | Arkusz UTF-8 BOM: `Channel Id, Channel Url, Channel Title, Folders, Muted, Note`. |

- **Gdzie przywrócić / zaimportować**: **Popup → Ustawienia → Import JSON** lub **Menedżer → Import (JSON / PocketTube / CSV)** (obsługuje kopie TubeFolders JSON, PocketTube JSON i Google Takeout `subscriptions.csv`) albo przez przycisk synchronizacji z kontem Chrome w ustawieniach Menedżera.

## Instalacja, aktualizacje i testy

- Pobierz `TubeFolders-v*.zip` z GitHub Releases lub wykonaj `git clone`, otwórz `chrome://extensions/`, włącz **Tryb dewelopera** → **Załaduj rozpakowane**.
- Aktualizacje: **Ustawienia → Aktualizacje z GitHub** (`owner/repo` → **Sprawdź aktualizacje**) lub `git pull` i kliknięcie **🔄** w `chrome://extensions/`.
- Komendy: `npm test`, `npm run validate`, `npm run package`. Licencja: [MIT](../LICENSE).

---

## Wesprzyj projekt

Jeśli TubeFolders ułatwia Ci porządkowanie subskrypcji YouTube, możesz wesprzeć rozwój projektu:

- **BTC**: `bc1q67htlnx5xslwwch5dqr6fngsarsan03mhvqez4`
- **ETH (ETH)**: `0xC7Fc76915e8ffc8430278BFc743F562C088BaaF5`
- **USDT (TRX)**: `TPDjNpzajhWBLVFXhTPGByCttB8aUYJ323`
