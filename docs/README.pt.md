# TubeFolders — Pastas e filtros de inscrições do YouTube

🌐 **Idiomas:** [English](../README.md) · [Русский](README.ru.md) · [Español](README.es.md) · **Português** · [Deutsch](README.de.md) · [Français](README.fr.md) · [Italiano](README.it.md) · [Türkçe](README.tr.md) · [Polski](README.pl.md) · [Українська](README.uk.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [简体中文](README.zh.md) · [हिन्दी](README.hi.md)

Extensão open-source para Google Chrome (Manifest V3) para organizar inscrições do YouTube em pastas e subpastas, filtrar feeds e playlists, acompanhar envios por RSS e manter tudo armazenado localmente sem chaves de API.

---

## Estrutura do projeto (onde fica cada arquivo)

- `manifest.json` — Configuração Chrome MV3, permissões e ordem dos scripts.
- `src/background/service_worker.js` — Fila de gravação, Chrome Sync, alarmes (`tf_auto_sync`), menus de contexto e busca RSS.
- `src/shared/` — `i18n.js` (14 idiomas), `models.js` (esquema, pastas/subpastas, notas, silenciamento, exportação/importação, checagem de versão), `youtubeParser.js` (parser YouTube e Atom RSS), `storage.js`.
- `src/content/` — Barra lateral com Arrastar e Soltar (`sidebar.js`), filtros de feed/playlists e emblemas na Página Inicial/Pesquisa (`feedFilter.js`), seleção em lote em `/feed/channels` (`channelsPage.js`), botões em páginas de vídeo/canal (`channelBadge.js`), seletor flutuante (`folderPicker.js`), atalho `Alt+F` (`main.js`).
- `src/popup/` e `src/manager/` — Popup compacto e Gerenciador em tela cheia; `_locales/` (15 idiomas no Chrome); `scripts/` (`validate.js`, `package.js`); `tests/` (testes unitários); `docs/` (READMEs traduzidos).

## Onde os dados são salvos

1. **Armazenamento local (`chrome.storage.local`)** na chave **`tubeFoldersState`**: `folders`, `channels`, `folderChannels`, `aliases`, `autoRules`, `settings` (`uiTheme`, idioma, `githubRepo`, filtros) e timestamps. Chave temporária `tfSkipResetUntil` (12 s) preserva a pasta escolhida ao abrir pelo Popup/Gerenciador.
   - No disco: Windows `%LOCALAPPDATA%\Google\Chrome\User Data\<Profile>\Local Extension Settings\<id>\`, macOS `~/Library/Application Support/Google/Chrome/<Profile>/Local Extension Settings/<id>/`, Linux `~/.config/google-chrome/<Profile>/Local Extension Settings/<id>/`.
2. **Chrome Sync opcional (`chrome.storage.sync`)** nas chaves **`tfSyncMeta`** e **`tfSync_0`…`tfSync_<N>`** (pastas, subpastas, vínculos, regras, silenciamentos, notas e preferências).

## O que fazer backup e onde restaurar

| Formato | Onde exportar | Arquivo | Conteúdo |
| :--- | :--- | :--- | :--- |
| **Backup JSON completo** | **Popup → Configurações → Exportar JSON** ou **Gerenciador → Exportar JSON** | `tubefolders-backup.json` | Todo o objeto `tubeFoldersState` para backup e restauração completa. |
| **OPML** | **Popup / Gerenciador → Exportar OPML** | `tubefolders-subscriptions.opml` | Árvore OPML 2.0 com URLs RSS do YouTube (`UC...`). |
| **CSV** | **Popup / Gerenciador → Exportar CSV** | `tubefolders-channels.csv` | Planilha UTF-8 BOM (`Channel Id, Channel Url, Channel Title, Folders, Muted, Note`). |

- **Onde restaurar / importar**: Em **Popup → Configurações → Importar JSON** ou **Gerenciador → Importar (JSON / PocketTube / CSV)** (suporta backup TubeFolders JSON, PocketTube JSON e Google Takeout `subscriptions.csv`), ou via **Sincronizar com Chrome Sync** nas configurações do Gerenciador.

## Instalação, atualizações e testes

- Baixe `TubeFolders-v*.zip` do GitHub Releases (ou `git clone`), abra `chrome://extensions/`, ative o **Modo do desenvolvedor** → **Carregar sem compactação**.
- Atualizações: **Configurações → Atualizações no GitHub** (`owner/repo` → **Verificar atualizações**) ou `git pull` + **🔄** em `chrome://extensions/`.
- Comandos: `npm test`, `npm run validate`, `npm run package`. Licença: [MIT](../LICENSE).

---

## Apoiar o projeto

Se o TubeFolders ajuda você a organizar suas inscrições do YouTube, você pode apoiar o desenvolvimento:

- **BTC**: `bc1q67htlnx5xslwwch5dqr6fngsarsan03mhvqez4`
- **ETH (ETH)**: `0xC7Fc76915e8ffc8430278BFc743F562C088BaaF5`
- **USDT (TRX)**: `TPDjNpzajhWBLVFXhTPGByCttB8aUYJ323`
