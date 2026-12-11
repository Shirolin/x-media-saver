<p>
  <img src="docs/images/icon.png" alt="X Media Saver" width="96" height="96" />
</p>

# X Media Saver

[x.com](https://x.com) / [twitter.com](https://twitter.com)에서 **이미지, 동영상, GIF, 여러 장을 원클릭 저장**. 버튼과 설정은 X Light / Dim / Lights Out를 따릅니다.

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md)

[![Greasy Fork](https://img.shields.io/badge/Greasy%20Fork-install-670000.svg)](https://greasyfork.org/ko/scripts/609511-x-media-saver)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

<p>
  <img src="docs/images/feed-overlay.png" alt="타임라인 사진·동영상의 다운로드 버튼" width="720" />
</p>

## 설치

1. [Tampermonkey](https://www.tampermonkey.net/) 또는 [Violentmonkey](https://violentmonkey.github.io/)를 설치하세요 (Greasemonkey, AdGuard Extra, Safari Userscripts도 가능).
2. [Greasy Fork — X Media Saver](https://greasyfork.org/ko/scripts/609511-x-media-saver)를 열고 초록 설치 버튼을 누르세요. 이 사본은 Greasy Fork에서 업데이트됩니다.
3. X를 새로고침하세요. 사진이나 동영상에 마우스를 올리면 저장 버튼이 나옵니다 (기본 오른쪽 위).

[`dist/x-media-saver.user.js`](dist/x-media-saver.user.js)를 로컬 파일이나 GitHub URL로 설치하면 Greasy Fork 업데이트를 **따라가지 않습니다**. 관리자는 처음 설치한 URL을 계속 확인합니다.

## 기능

- 각 이미지, 동영상, GIF에 버튼. 2개 이상이면 게시물에 **Save All**
- 원본, 또는 기기에서 JPG / WebP로 변환
- 게시물에 있으면 최고 비트레이트 MP4
- 네 모서리와 0–96px 여백으로 다른 스크립트와 겹치지 않게
- 파일 이름 템플릿, 다운로드 기록, Twitter Click'n'Save JSON 가져오기
- UI 영 / 간체 / 번체 / 일 / 한 (`Alt+S` 설정, 라이트박스 `S` 저장, `Shift+클릭`으로 직링크 복사)

<p>
  <img src="docs/images/settings-dark.png" alt="설정 패널" width="400" />
</p>

## 자주 묻는 질문

**썸네일이 아니라 원본을 받으려면?**  
사진의 버튼을 클릭하세요. orig CDN을 씁니다.

**동영상을 MP4로 받으려면?**  
동영상의 같은 버튼. 비트레이트가 여러 개면 가장 높은 것을 고릅니다.

**여러 장을 한 번에 저장할 수 있나요?**  
동작 바의 **Save All** (그 게시물에 켜 둔 미디어가 2개 이상일 때).

**버튼이 다른 확장과 겹칩니다.**  
설정 → 일반 → 버튼 위치와 여백.

**동영상만 필요합니다.**  
설정 → 일반 → 미디어 종류: 동영상만 남기세요.

**JPG로 했는데 파일이 PNG입니다.**  
1.0.4 이상을 쓰세요. 파일 헤더를 보고 다시 인코딩합니다. CDN `format=jpg`만으로는 부족합니다.

**타임라인을 서버로 보내나요?**  
보내지 않습니다. [PRIVACY.md](PRIVACY.md).

## 개발

`npm test`는 `dist/x-media-saver.user.js`를 빌드한 뒤 unit과 헤드리스 Chrome e2e를 돌립니다. 절차: [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md), [PROJECT.md](PROJECT.md).

## 후원

도움이 되었다면 Star를 주시거나 커피 한 잔 사 주세요:

- [Afdian (爱发电)](https://ifdian.net/a/shirolin)
- [Ko-fi](https://ko-fi.com/shirolin)

같은 작성자의 X용 도구: [PostPress](https://github.com/Shirolin/postpress) (게시물을 카드로), [X-Puzzle-Kit](https://github.com/Shirolin/X-Puzzle-Kit) (이미지 자르기·이어 붙이기).

## 라이선스

[MIT](LICENSE). X Corp.와 무관합니다. 선행 구현은 [CREDITS.md](CREDITS.md).
