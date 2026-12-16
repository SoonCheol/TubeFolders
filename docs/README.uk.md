# TubeFolders — Теки та фільтри підписок YouTube

🌐 **Мови:** [English](../README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Português](README.pt.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Italiano](README.it.md) · [Türkçe](README.tr.md) · [Polski](README.pl.md) · **Українська** · [日本語](README.ja.md) · [한국어](README.ko.md) · [简体中文](README.zh.md) · [हिन्दी](README.hi.md)

Відкрите розширення для Google Chrome (Manifest V3), яке дозволяє створювати теки й підтеки для підписок YouTube, фільтрувати стрічку та плейлисти, переглядати свіжі відео через RSS і зберігати всі дані локально без API-ключів.

---

## Де що лежить (структура проєкту)

- `manifest.json` — конфігурація Manifest V3, дозволи та порядок скриптів.
- `src/background/service_worker.js` — черга змін, Chrome Sync, автосинхронізація (`tf_auto_sync`), контекстне меню та завантаження RSS.
- `src/shared/` — `i18n.js` (14 мов), `models.js` (схема, теки/підтеки, нотатки, заглушення, експорт/імпорт, перевірка оновлень), `youtubeParser.js` (парсер YouTube та Atom RSS), `storage.js`.
- `src/content/` — інтеграція в бічне меню (`sidebar.js`), фільтри стрічки/плейлистів та бейджі Головної/Пошуку (`feedFilter.js`), масове сортування на `/feed/channels` (`channelsPage.js`), кнопки на сторінках відео/каналів (`channelBadge.js`), вікно вибору теки (`folderPicker.js`), гаряча клавіша `Alt+F` (`main.js`).
- `src/popup/` — компактне спливаюче вікно; `src/manager/` — повноекранний менеджер; `_locales/` — локалізація Chrome для 15 регіонів; `scripts/` — `validate.js` та `package.js`; `tests/` — автотести; `docs/` — переклади README.

## Куди зберігаються дані

1. **Локально (`chrome.storage.local`)** під ключем **`tubeFoldersState`**: `folders`, `channels`, `folderChannels`, `aliases`, `autoRules`, `settings` (тема `dark`/`light`/`auto`, мова, `githubRepo`, фільтри) і час синхронізації. Тимчасовий ключ `tfSkipResetUntil` (12 сек.) використовується при переході у стрічку конкретної теки.
   - Шлях на диску Chrome: Windows `%LOCALAPPDATA%\Google\Chrome\User Data\<Profile>\Local Extension Settings\<id>\`, macOS `~/Library/Application Support/Google/Chrome/<Profile>/Local Extension Settings/<id>/`, Linux `~/.config/google-chrome/<Profile>/Local Extension Settings/<id>/`.
2. **Опційна синхронізація Chrome Sync (`chrome.storage.sync`)** під ключами **`tfSyncMeta`** і **`tfSync_0`…`tfSync_<N>`** (теки, підтеки, зв’язки каналів, автоправила, приховані канали, нотатки та базові налаштування).

## Що можна резервувати і де відновити

| Формат | Де експортувати | Файл | Зміст |
| :--- | :--- | :--- | :--- |
| **Повний JSON** | **Popup → Налаштування → Експорт JSON** або **Менеджер → Експорт JSON** | `tubefolders-backup.json` | Увесь стан `tubeFoldersState` для повного перенесення й відновлення. |
| **OPML** | **Popup / Менеджер → Експорт OPML** | `tubefolders-subscriptions.opml` | Дерево тек OPML 2.0 з RSS-посиланнями каналів (`UC...`). |
| **CSV** | **Popup / Менеджер → Експорт CSV** | `tubefolders-channels.csv` | Таблиця з колонками `Channel Id, Channel Url, Channel Title, Folders, Muted, Note`. |

- **Де відновити / імпортувати**: **Popup → Налаштування → Імпорт JSON** або **Менеджер → Імпорт (JSON / PocketTube / CSV)** (підтримує резервні копії TubeFolders JSON, експорт PocketTube JSON і Google Takeout `subscriptions.csv`), або через кнопку **Синхронізувати з акаунтом Chrome** в Налаштуваннях Менеджера.

## Встановлення, оновлення та команди

1. Завантажте `TubeFolders-v*.zip` із GitHub Releases (або `git clone`), відкрийте `chrome://extensions/`, увімкніть **Режим розробника** → **Завантажити розпаковане розширення**.
2. Перевірка оновлень: **Налаштування → Оновлення з GitHub** (`owner/repo` → **Перевірити оновлення** → **Завантажити ZIP**) або `git pull` + **🔄** у Chrome.
3. Тести та збірка: `npm test`, `npm run validate`, `npm run package`. Ліцензія: [MIT](../LICENSE).

---

## Підтримати проєкт

Якщо TubeFolders допомагає вам організовувати підписки YouTube, ви можете підтримати розвиток проєкту:

- **BTC**: `bc1q67htlnx5xslwwch5dqr6fngsarsan03mhvqez4`
- **ETH (ETH)**: `0xC7Fc76915e8ffc8430278BFc743F562C088BaaF5`
- **USDT (TRX)**: `TPDjNpzajhWBLVFXhTPGByCttB8aUYJ323`
