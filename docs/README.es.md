# TubeFolders — Carpetas y filtros de suscripciones de YouTube

🌐 **Idiomas:** [English](../README.md) · [Русский](README.ru.md) · **Español** · [Português](README.pt.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Italiano](README.it.md) · [Türkçe](README.tr.md) · [Polski](README.pl.md) · [Українська](README.uk.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [简体中文](README.zh.md) · [हिन्दी](README.hi.md)

Extensión open-source para Google Chrome (Manifest V3) para organizar suscripciones de YouTube en carpetas y subcarpetas, filtrar el feed de suscripciones y listas, consultar vídeos recientes vía RSS y controlar tus datos localmente sin claves API.

---

## Estructura del proyecto (dónde está cada archivo)

- `manifest.json` — Configuración Chrome MV3, permisos y orden de carga de scripts.
- `src/background/service_worker.js` — Mutaciones en cola, Chrome Sync, alarmas (`tf_auto_sync`), menús contextuales y descarga RSS.
- `src/shared/` — `i18n.js` (14 idiomas), `models.js` (esquema, carpetas/subcarpetas, notas, silenciar, exportar/importar, actualizaciones), `youtubeParser.js` (parser de YouTube y Atom RSS), `storage.js`.
- `src/content/` — Barra lateral con Arrastrar y Soltar (`sidebar.js`), filtros de feed/listas e insignias en Inicio y Búsqueda (`feedFilter.js`), selección múltiple en `/feed/channels` (`channelsPage.js`), botones en páginas de vídeo/canal (`channelBadge.js`), selector emergente (`folderPicker.js`), atajo `Alt+F` (`main.js`).
- `src/popup/` y `src/manager/` — Popup rápido y Gestor a pantalla completa; `_locales/` (15 locales Chrome); `scripts/` (`validate.js`, `package.js`); `tests/` (pruebas unitarias); `docs/` (READMEs traducidos).

## Dónde se guardan los datos

1. **Almacenamiento local (`chrome.storage.local`)** bajo la clave **`tubeFoldersState`**: `folders`, `channels`, `folderChannels`, `aliases`, `autoRules`, `settings` (`uiTheme`, idioma, `githubRepo`, filtros) y marcas de tiempo. Clave temporal `tfSkipResetUntil` (12 s) al abrir una carpeta directamente desde el Popup/Gestor.
   - Rutas físicas en Chrome: Windows `%LOCALAPPDATA%\Google\Chrome\User Data\<Profile>\Local Extension Settings\<id>\`, macOS `~/Library/Application Support/Google/Chrome/<Profile>/Local Extension Settings/<id>/`, Linux `~/.config/google-chrome/<Profile>/Local Extension Settings/<id>/`.
2. **Sincronización opcional Chrome Sync (`chrome.storage.sync`)** bajo **`tfSyncMeta`** y **`tfSync_0`…`tfSync_<N>`** (árbol de carpetas, asignaciones, reglas automáticas, canales silenciados, notas y preferencias principales).

## Qué respaldar y dónde restaurar

| Formato | Dónde exportar | Archivo | Contenido |
| :--- | :--- | :--- | :--- |
| **Copia JSON completa** | **Popup → Ajustes → Exportar JSON** o **Gestor → Exportar JSON** | `tubefolders-backup.json` | Estado completo `tubeFoldersState` para copia de seguridad y restauración íntegra. |
| **OPML** | **Popup / Gestor → Exportar OPML** | `tubefolders-subscriptions.opml` | Árbol OPML 2.0 con feeds RSS de YouTube (`UC...`). |
| **CSV** | **Popup / Gestor → Exportar CSV** | `tubefolders-channels.csv` | Hoja UTF-8 BOM (`Channel Id, Channel Url, Channel Title, Folders, Muted, Note`). |

- **Dónde restaurar / importar**: En **Popup → Ajustes → Importar JSON** o **Gestor → Importar (JSON / PocketTube / CSV)** (admite copias TubeFolders JSON, PocketTube JSON y Google Takeout `subscriptions.csv`), o mediante **Sincronizar con Chrome Sync** en los ajustes del Gestor.

## Instalación, actualizaciones y pruebas

- Descarga `TubeFolders-v*.zip` desde GitHub Releases (o `git clone`), abre `chrome://extensions/`, activa **Modo de desarrollador** → **Cargar descomprimida**.
- Actualizaciones: **Ajustes → Actualizaciones desde GitHub** (`owner/repo` → **Buscar actualizaciones**) o `git pull` + **🔄** en `chrome://extensions/`.
- Comandos: `npm test`, `npm run validate`, `npm run package`. Licencia: [MIT](../LICENSE).

---

## Apoyar el proyecto

Si TubeFolders te ayuda a organizar tus suscripciones de YouTube, puedes apoyar su desarrollo:

- **BTC**: `bc1q67htlnx5xslwwch5dqr6fngsarsan03mhvqez4`
- **ETH (ETH)**: `0xC7Fc76915e8ffc8430278BFc743F562C088BaaF5`
- **USDT (TRX)**: `TPDjNpzajhWBLVFXhTPGByCttB8aUYJ323`
