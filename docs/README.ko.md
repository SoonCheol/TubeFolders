# TubeFolders — YouTube 구독 폴더 및 피드 정리 도구

🌐 **언어:** [English](../README.md) · [Русский](README.ru.md) · [Español](README.es.md) · [Português](README.pt.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Italiano](README.it.md) · [Türkçe](README.tr.md) · [Polski](README.pl.md) · [Українська](README.uk.md) · [日本語](README.ja.md) · **한국어** · [简体中文](README.zh.md) · [हिन्दी](README.hi.md)

YouTube 구독 채널을 폴더와 하위 폴더로 정리하고, 구독 피드 및 재생목록을 필터링하며, RSS로 최신 동영상을 확인하고 API 키 없이 모든 데이터를 로컬에서 관리할 수 있는 오픈소스 Google Chrome 확장 프로그램(Manifest V3)입니다.

---

## 프로젝트 구조 (파일 위치 안내)

- `manifest.json` — Chrome MV3 설정, 권한 및 스크립트 로드 순서.
- `src/background/service_worker.js` — 순차 저장 큐, Chrome Sync, 자동 동기화 알람(`tf_auto_sync`), 우클릭 메뉴 및 RSS 가져오기.
- `src/shared/` — `i18n.js`(14개 언어), `models.js`(상태 스키마, 폴더/하위 폴더, 메모, 숨기기, 내보내기/가져오기, 업데이트 확인), `youtubeParser.js`(YouTube 및 Atom RSS 파서), `storage.js`.
- `src/content/` — 사이드바 드래그 앤 드롭(`sidebar.js`), 피드/재생목록 필터 및 홈/검색 배지(`feedFilter.js`), `/feed/channels` 일괄 정렬(`channelsPage.js`), 동영상/채널 페이지 버튼(`channelBadge.js`), 폴더 선택기(`folderPicker.js`), 단축키 `Alt+F`(`main.js`).
- `src/popup/` & `src/manager/` — 팝업 및 전체 화면 관리자; `_locales/`(15개 Chrome 로케일); `scripts/`(`validate.js`, `package.js`); `tests/`(단위 테스트); `docs/`(번역된 README).

## 데이터 저장 위치

1. **로컬 스토리지(`chrome.storage.local`)** 의 **`tubeFoldersState`** 키: `folders`, `channels`, `folderChannels`, `aliases`, `autoRules`, `settings`(테마 `dark`/`light`/`auto`, 언어, `githubRepo`, 필터) 및 동기화 타임스탬프를 저장합니다. 특정 폴더로 이동할 때 12초간 임시 키 `tfSkipResetUntil`을 사용합니다.
   - 디스크 내 Chrome 프로필 폴더: Windows `%LOCALAPPDATA%\Google\Chrome\User Data\<Profile>\Local Extension Settings\<id>\`, macOS `~/Library/Application Support/Google/Chrome/<Profile>/Local Extension Settings/<id>/`, Linux `~/.config/google-chrome/<Profile>/Local Extension Settings/<id>/`.
2. **선택적 Chrome Sync(`chrome.storage.sync`)** 의 **`tfSyncMeta`** 및 **`tfSync_0`…`tfSync_<N>`** 키(폴더 트리, 채널 매핑, 자동 규칙, 숨긴 채널, 메모, 주요 설정).

## 백업 항목 및 복원 위치

| 형식 | 내보내기 위치 | 파일명 | 포함 내용 |
| :--- | :--- | :--- | :--- |
| **전체 JSON 백업** | **팝업 → 설정 → JSON 내보내기** 또는 **관리자 → JSON 내보내기** | `tubefolders-backup.json` | 전체 상태 `tubeFoldersState` (완전 백업 및 복원용). |
| **OPML** | **팝업 / 관리자 → OPML 내보내기** | `tubefolders-subscriptions.opml` | YouTube RSS 링크(`UC...`)가 포함된 OPML 2.0 폴더 트리. |
| **CSV** | **팝업 / 관리자 → CSV 내보내기** | `tubefolders-channels.csv` | UTF-8 BOM 표(`Channel Id, Channel Url, Channel Title, Folders, Muted, Note`). |

- **복원 / 가져오기 위치**: **팝업 → 설정 → JSON 가져오기** 또는 **관리자 → 가져오기 (JSON / PocketTube / CSV)**(TubeFolders JSON 백업, PocketTube JSON, Google Takeout `subscriptions.csv` 지원), 또는 관리자 설정의 **지금 Chrome 계정과 동기화** 버튼으로 복원할 수 있습니다.

## 설치, 업데이트 및 테스트

- GitHub Releases에서 `TubeFolders-v*.zip` 다운로드 후 압축 해제(또는 `git clone`), `chrome://extensions/` 열기 → **개발자 모드** 활성화 → **압축해제된 확장 프로그램을 로드합니다**.
- 업데이트: **설정 → GitHub 업데이트**(`owner/repo` 입력 → **업데이트 확인**) 또는 `git pull` 후 `chrome://extensions/`에서 **🔄**.
- 명령어: `npm test`, `npm run validate`, `npm run package`. 라이선스: [MIT](../LICENSE).

---

## 프로젝트 후원

TubeFolders가 YouTube 구독 정리에 도움이 된다면 개발을 후원하실 수 있습니다:

- **BTC**: `bc1q67htlnx5xslwwch5dqr6fngsarsan03mhvqez4`
- **ETH (ETH)**: `0xC7Fc76915e8ffc8430278BFc743F562C088BaaF5`
- **USDT (TRX)**: `TPDjNpzajhWBLVFXhTPGByCttB8aUYJ323`
