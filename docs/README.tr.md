# TubeFolders — YouTube Abonelik Klasörleri ve Akış Filtresi

🌐 **Diller:** [English](../README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Português](README.pt.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Italiano](README.it.md) · **Türkçe** · [Polski](README.pl.md) · [Українська](README.uk.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [简体中文](README.zh.md) · [हिन्दी](README.hi.md)

YouTube aboneliklerini klasör ve alt klasörlerde düzenlemek, Abonelikler ve oynatma listesi akışlarını filtrelemek, RSS ile son videoları görmek ve verilerinizi API anahtarı olmadan yerel olarak saklamak için açık kaynaklı Google Chrome uzantısı (Manifest V3).

---

## Proje Yapısı (Neyin Nerede Olduğu)

- `manifest.json` — Chrome MV3 yapılandırması, izinler ve betik sırası.
- `src/background/service_worker.js` — Sıralı veri yazma, Chrome Sync, zamanlayıcılar (`tf_auto_sync`), sağ tık menüsü ve RSS çekme.
- `src/shared/` — `i18n.js` (14 dil), `models.js` (veri şeması, klasörler/alt klasörler, notlar, sessize alma, dışa/içe aktarma, sürüm kontrolü), `youtubeParser.js` (YouTube ve Atom RSS ayrıştırıcı), `storage.js`.
- `src/content/` — Sürükle-Bırak kenar çubuğu (`sidebar.js`), akış/liste filtreleri ve Ana Sayfa/Arama rozetleri (`feedFilter.js`), `/feed/channels` toplu seçimi (`channelsPage.js`), kanal/video düğmeleri (`channelBadge.js`), klasör seçici (`folderPicker.js`), `Alt+F` kısayolu (`main.js`).
- `src/popup/` & `src/manager/` — Açılır pencere ve tam ekran Yönetici; `_locales/` (15 Chrome dili); `scripts/` (`validate.js`, `package.js`); `tests/` (birim testleri); `docs/` (çevrilmiş belgeler).

## Veriler Nereye Kaydedilir?

1. **Yerel depolama (`chrome.storage.local`)**, **`tubeFoldersState`** anahtarı altında: `folders`, `channels`, `folderChannels`, `aliases`, `autoRules`, `settings` (`uiTheme`, dil, `githubRepo`, filtreler) ve senkronizasyon zamanları. Popup/Yöneticiden doğrudan klasör açarken geçici `tfSkipResetUntil` (12 sn) anahtarı kullanılır.
   - Diskteki Chrome profil yolları: Windows `%LOCALAPPDATA%\Google\Chrome\User Data\<Profile>\Local Extension Settings\<id>\`, macOS `~/Library/Application Support/Google/Chrome/<Profile>/Local Extension Settings/<id>/`, Linux `~/.config/google-chrome/<Profile>/Local Extension Settings/<id>/`.
2. **İsteğe bağlı Chrome Sync (`chrome.storage.sync`)**, **`tfSyncMeta`** ve **`tfSync_0`…`tfSync_<N>`** anahtarları altında (klasör ağacı, kanal eşleşmeleri, otomatik kurallar, gizlenen kanallar, notlar ve temel ayarlar).

## Yedekleme ve Geri Yükleme

| Biçim | Nereden dışa aktarılır | Dosya | İçerik |
| :--- | :--- | :--- | :--- |
| **Tam JSON Yedeği** | **Popup → Ayarlar → JSON Dışa Aktar** veya **Yönetici → JSON Dışa Aktar** | `tubefolders-backup.json` | Tüm `tubeFoldersState` verisi (tam yedek ve geri yükleme için). |
| **OPML** | **Popup / Yönetici → OPML Dışa Aktar** | `tubefolders-subscriptions.opml` | YouTube RSS beslemelerini (`UC...`) içeren OPML 2.0 klasör ağacı. |
| **CSV** | **Popup / Yönetici → CSV Dışa Aktar** | `tubefolders-channels.csv` | UTF-8 BOM tablosu (`Channel Id, Channel Url, Channel Title, Folders, Muted, Note`). |

- **Nereden geri yüklenir / içe aktarılır**: **Popup → Ayarlar → JSON İçe Aktar** veya **Yönetici → İçe Aktar (JSON / PocketTube / CSV)** (TubeFolders JSON yedekleri, PocketTube JSON ve Google Takeout `subscriptions.csv` desteklenir) ya da Yönetici ayarlarındaki **Şimdi Chrome hesabıyla eşitle** düğmesiyle.

## Kurulum, Güncelleme ve Testler

- GitHub Releases’dan `TubeFolders-v*.zip` dosyasını indirin (veya `git clone`), `chrome://extensions/` sayfasını açın, **Geliştirici modu** → **Paketlenmemiş öğe yükle**.
- Güncelleme: **Ayarlar → GitHub güncellemeleri** (`owner/repo` → **Güncellemeleri kontrol et**) veya `git pull` + `chrome://extensions/` üzerinde **🔄**.
- Komutlar: `npm test`, `npm run validate`, `npm run package`. Lisans: [MIT](../LICENSE).

---

## Projeyi destekle

TubeFolders YouTube aboneliklerinizi düzenlemenize yardımcı oluyorsa geliştirmeyi destekleyebilirsiniz:

- **BTC**: `bc1q67htlnx5xslwwch5dqr6fngsarsan03mhvqez4`
- **ETH (ETH)**: `0xC7Fc76915e8ffc8430278BFc743F562C088BaaF5`
- **USDT (TRX)**: `TPDjNpzajhWBLVFXhTPGByCttB8aUYJ323`
