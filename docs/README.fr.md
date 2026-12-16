# TubeFolders — Dossiers et filtres d’abonnements YouTube

🌐 **Langues :** [English](../README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Português](README.pt.md) · [Deutsch](README.de.md) · **Français** · [Italiano](README.it.md) · [Türkçe](README.tr.md) · [Polski](README.pl.md) · [Українська](README.uk.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [简体中文](README.zh.md) · [हिन्दी](README.hi.md)

Extension Chrome open-source (Manifest V3) permettant d’organiser vos abonnements YouTube en dossiers et sous-dossiers, filtrer votre flux et vos playlists, suivre les publications via RSS et conserver vos données en local sans aucune clé API.

---

## Structure du projet (où se trouve chaque fichier)

- `manifest.json` — Configuration Manifest V3, autorisations et ordre des scripts.
- `src/background/service_worker.js` — File de mutations, Chrome Sync, alarmes (`tf_auto_sync`), menus contextuels et flux RSS.
- `src/shared/` — `i18n.js` (14 langues), `models.js` (schéma, dossiers/sous-dossiers, notes, masquage, export/import, vérification des versions), `youtubeParser.js` (extraction YouTube et RSS Atom), `storage.js`.
- `src/content/` — Barre latérale Glisser-Déposer (`sidebar.js`), filtres Abonnements/Playlists et badges Accueil/Recherche (`feedFilter.js`), sélection groupée sur `/feed/channels` (`channelsPage.js`), boutons sur pages vidéo/chaîne (`channelBadge.js`), sélecteur de dossier (`folderPicker.js`), raccourci `Alt+F` (`main.js`).
- `src/popup/` & `src/manager/` — Fenêtre Popup et Gestionnaire plein écran ; `_locales/` (15 langues Chrome) ; `scripts/` (`validate.js`, `package.js`) ; `tests/` (tests unitaires) ; `docs/` (README traduits).

## Où les données sont-elles enregistrées ?

1. **Stockage local (`chrome.storage.local`)** sous la clé **`tubeFoldersState`** : `folders`, `channels`, `folderChannels`, `aliases`, `autoRules`, `settings` (`uiTheme`, langue, `githubRepo`, filtres) et dates de synchronisation. La clé temporaire `tfSkipResetUntil` (12 s) préserve le filtre choisi lors de l’ouverture depuis le Popup/Gestionnaire.
   - Sur le disque : Windows `%LOCALAPPDATA%\Google\Chrome\User Data\<Profile>\Local Extension Settings\<id>\`, macOS `~/Library/Application Support/Google/Chrome/<Profile>/Local Extension Settings/<id>/`, Linux `~/.config/google-chrome/<Profile>/Local Extension Settings/<id>/`.
2. **Synchronisation Chrome optionnelle (`chrome.storage.sync`)** sous **`tfSyncMeta`** et **`tfSync_0`…`tfSync_<N>`** (arborescence des dossiers, associations, règles auto, chaînes masquées, notes et préférences).

## Sauvegarde et restauration (quoi sauvegarder et où restaurer)

| Format | Où exporter | Fichier | Contenu |
| :--- | :--- | :--- | :--- |
| **Sauvegarde JSON complète** | **Popup → Paramètres → Exporter JSON** ou **Gestionnaire → Exporter JSON** | `tubefolders-backup.json` | L’état complet `tubeFoldersState` pour sauvegarde et restauration intégrales. |
| **OPML** | **Popup / Gestionnaire → Exporter OPML** | `tubefolders-subscriptions.opml` | Arborescence OPML 2.0 avec flux RSS YouTube (`UC...`). |
| **CSV** | **Popup / Gestionnaire → Exporter CSV** | `tubefolders-channels.csv` | Tableau UTF-8 BOM : `Channel Id, Channel Url, Channel Title, Folders, Muted, Note`. |

- **Où restaurer / importer** : **Popup → Paramètres → Importer JSON** ou **Gestionnaire → Importer (JSON / PocketTube / CSV)** (accepte sauvegardes TubeFolders JSON, export PocketTube JSON et Google Takeout `subscriptions.csv`), ou via **Synchroniser avec Chrome Sync** dans les paramètres du Gestionnaire.

## Installation, mises à jour et tests

- Téléchargez `TubeFolders-v*.zip` depuis GitHub Releases (ou `git clone`), ouvrez `chrome://extensions/`, activez le **Mode développeur** → **Charger l’extension non empaquetée**.
- Mises à jour : **Paramètres → Mises à jour GitHub** (`owner/repo` → **Vérifier les mises à jour**) ou `git pull` + **🔄** dans `chrome://extensions/`.
- Commandes : `npm test`, `npm run validate`, `npm run package`. Licence : [MIT](../LICENSE).

---

## Soutenir le projet

Si TubeFolders vous aide à organiser vos abonnements YouTube, vous pouvez soutenir son développement :

- **BTC** : `bc1q67htlnx5xslwwch5dqr6fngsarsan03mhvqez4`
- **ETH (ETH)** : `0xC7Fc76915e8ffc8430278BFc743F562C088BaaF5`
- **USDT (TRX)** : `TPDjNpzajhWBLVFXhTPGByCttB8aUYJ323`
