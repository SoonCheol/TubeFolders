# TubeFolders — YouTube सदस्यता फ़ोल्डर और फ़ीड व्यवस्थित करने वाला एक्सटेंशन

🌐 **भाषाएँ:** [English](../README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Português](README.pt.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Italiano](README.it.md) · [Türkçe](README.tr.md) · [Polski](README.pl.md) · [Українська](README.uk.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [简体中文](README.zh.md) · **हिन्दी**

Google Chrome (Manifest V3) के लिए एक ओपन-सोर्स एक्सटेंशन, जो बिना किसी API कुंजी या बाहरी सर्वर के YouTube सदस्यताओं को फ़ोल्डर और सबफ़ोल्डर में व्यवस्थित करने, फ़ीड व प्लेलिस्ट फ़िल्टर करने, RSS से नए वीडियो देखने और डेटा को स्थानीय रूप से सुरक्षित रखने की सुविधा देता है।

---

## प्रोजेक्ट संरचना (कौन सी फ़ाइल कहाँ है)

- `manifest.json` — Chrome MV3 कॉन्फ़िगरेशन, अनुमतियाँ और स्क्रिप्ट लोड क्रम।
- `src/background/service_worker.js` — क्रमिक डेटा बचत, Chrome Sync, ऑटो-सिंक अलार्म (`tf_auto_sync`), राइट-क्लिक मेनू और RSS फ़ेचर।
- `src/shared/` — `i18n.js` (14 भाषाएँ), `models.js` (स्कीमा, फ़ोल्डर/सबफ़ोल्डर, नोट्स, म्यूट, आयात/निर्यात, अपडेट जाँच), `youtubeParser.js` (YouTube व Atom RSS पार्सर), `storage.js`।
- `src/content/` — साइडबार ड्रैग एंड ड्रॉप (`sidebar.js`), फ़ीड/प्लेलिस्ट फ़िल्टर व होम/खोज बैज (`feedFilter.js`), `/feed/channels` बल्क चयन (`channelsPage.js`), वीडियो/चैनल पेज बटन (`channelBadge.js`), फ़ोल्डर पिकर (`folderPicker.js`), शॉर्टकट `Alt+F` (`main.js`)।
- `src/popup/` व `src/manager/` — पॉपअप और फ़ुल-स्क्रीन मैनेजर; `_locales/` (15 Chrome लोकेल); `scripts/` (`validate.js`, `package.js`); `tests/` (यूनिट टेस्ट); `docs/` (अनुवादित README)।

## डेटा कहाँ सेव होता है

1. **लोकल स्टोरेज (`chrome.storage.local`)** में **`tubeFoldersState`** कुंजी के अंतर्गत: `folders`, `channels`, `folderChannels`, `aliases`, `autoRules`, `settings` (`uiTheme`, भाषा, `githubRepo`, फ़िल्टर) और सिंक समय। किसी फ़ोल्डर को सीधे खोलने पर अस्थायी कुंजी `tfSkipResetUntil` (12 सेकंड) का उपयोग होता है।
   - डिस्क पर Chrome प्रोफ़ाइल पथ: Windows `%LOCALAPPDATA%\Google\Chrome\User Data\<Profile>\Local Extension Settings\<id>\`, macOS `~/Library/Application Support/Google/Chrome/<Profile>/Local Extension Settings/<id>/`, Linux `~/.config/google-chrome/<Profile>/Local Extension Settings/<id>/`।
2. **वैकल्पिक Chrome Sync (`chrome.storage.sync`)** में **`tfSyncMeta`** और **`tfSync_0`…`tfSync_<N>`** कुंजियाँ (फ़ोल्डर ट्री, चैनल असाइनमेंट, ऑटो-नियम, म्यूट चैनल, नोट्स और मुख्य सेटिंग्स)।

## बैकअप और पुनर्स्थापना (क्या बैकअप करें और कहाँ रीस्टोर करें)

| फ़ॉर्मेट | कहाँ से निर्यात करें | फ़ाइल | सामग्री |
| :--- | :--- | :--- | :--- |
| **पूर्ण JSON बैकअप** | **पॉपअप → सेटिंग्स → JSON निर्यात** या **मैनेजर → JSON निर्यात** | `tubefolders-backup.json` | संपूर्ण `tubeFoldersState` (पूर्ण बैकअप व पुनर्स्थापना के लिए)। |
| **OPML** | **पॉपअप / मैनेजर → OPML निर्यात** | `tubefolders-subscriptions.opml` | YouTube RSS लिंक (`UC...`) के साथ OPML 2.0 फ़ोल्डर ट्री। |
| **CSV** | **पॉपअप / मैनेजर → CSV निर्यात** | `tubefolders-channels.csv` | UTF-8 BOM तालिका (`Channel Id, Channel Url, Channel Title, Folders, Muted, Note`)। |

- **कहाँ से रीस्टोर / आयात करें**: **पॉपअप → सेटिंग्स → JSON आयात** या **मैनेजर → आयात (JSON / PocketTube / CSV)** (TubeFolders JSON बैकअप, PocketTube JSON और Google Takeout `subscriptions.csv` समर्थित), या मैनेजर सेटिंग्स में **अभी Chrome Sync से सिंक करें** बटन के माध्यम से।

## इंस्टॉलेशन, अपडेट और टेस्ट

- GitHub Releases से `TubeFolders-v*.zip` डाउनलोड कर अनज़िप करें (या `git clone` करें), `chrome://extensions/` खोलें, **डेवलपर मोड** चालू करें → **अनपैक्ड लोड करें**।
- अपडेट: **सेटिंग्स → GitHub अपडेट** (`owner/repo` → **अपडेट जांचें**) या `git pull` के बाद `chrome://extensions/` में **🔄** दबाएँ।
- कमांड: `npm test`, `npm run validate`, `npm run package`। लाइसेंस: [MIT](../LICENSE)।

---

## प्रोजेक्ट का समर्थन करें

यदि TubeFolders आपके YouTube सब्सक्रिप्शन व्यवस्थित करने में मदद करता है, तो आप इसके विकास में सहयोग कर सकते हैं:

- **BTC**: `bc1q67htlnx5xslwwch5dqr6fngsarsan03mhvqez4`
- **ETH (ETH)**: `0xC7Fc76915e8ffc8430278BFc743F562C088BaaF5`
- **USDT (TRX)**: `TPDjNpzajhWBLVFXhTPGByCttB8aUYJ323`
