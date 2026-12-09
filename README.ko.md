# X Media Saver — 트위터 / Twitter / X 이미지·동영상 다운로더

**트위터 이미지·동영상 다운로더** 유저스크립트. [x.com](https://x.com) / [twitter.com](https://twitter.com) 타임라인, 게시물, 라이트박스에서 원본 이미지, 최고 비트레이트 MP4, GIF, 여러 장을 원클릭 저장합니다. 버튼과 설정은 X Light / Dim / Lights Out를 따릅니다.

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Greasy Fork에서 설치](https://greasyfork.org/ko/scripts/609511-x-media-saver) (Tampermonkey / Violentmonkey)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Greasy Fork](https://img.shields.io/badge/Greasy%20Fork-install-670000.svg)](https://greasyfork.org/ko/scripts/609511-x-media-saver)
[![userscript](https://img.shields.io/badge/userscript-.user.js-yellow)](https://update.greasyfork.org/scripts/609511/X%20Media%20Saver.user.js)

<p>
  <img src="docs/images/feed-overlay.png" alt="Twitter / X 타임라인의 이미지·동영상 다운로드 버튼" width="720" />
</p>

## Twitter / X 이미지, 동영상, GIF 다운로드

1. 먼저 스크립트 관리자를 설치하세요: [Tampermonkey](https://www.tampermonkey.net/), [Violentmonkey](https://violentmonkey.github.io/), Greasemonkey, AdGuard Extra, Userscripts (Safari).
2. **정식 설치:** [Greasy Fork — 트위터 이미지 동영상 다운로더](https://greasyfork.org/ko/scripts/609511-x-media-saver)의 초록 버튼. 이 사본은 Greasy Fork에서만 업데이트됩니다.
3. **GitHub:** [Releases](https://github.com/Shirolin/x-media-saver/releases/latest) 또는 `release` 브랜치 raw. 관리자는 **처음 설치한 URL**을 계속 확인합니다.
4. X를 새로고침하세요. 사진이나 동영상에 마우스를 올리면 설정한 모서리(기본 오른쪽 위)에 저장 버튼이 나옵니다.

로컬 [`dist/x-media-saver.user.js`](dist/x-media-saver.user.js) 설치는 자동 업데이트되지 않습니다. 배포: [docs/RELEASING.md](docs/RELEASING.md).

## 기능

- 각 트위터 이미지 / 동영상 / GIF에 저장 버튼, 여러 장은 동작 바의 **Save All**
- **미디어 종류**: 이미지, 동영상, GIF를 따로 끄면 버튼도 사라짐
- **버튼 위치**: 네 모서리 + 0–96px 여백, 다른 스크립트와 겹치지 않게
- **원본 / JPG / WebP**: JPG와 WebP는 기기 canvas에서 다시 인코딩 (CDN `format=`만 바꾸는 것이 아님)
- 게시물에 있으면 `video.twimg.com` 최고 비트레이트 MP4
- 파일 이름 템플릿 (`src/constants.ts`의 `TEMPLATE_TOKENS`)과 프리셋 4종
- 다운로드 기록 (미디어별 또는 게시물별). Twitter Click'n'Save JSON 가져오기 가능
- 해석 순서: 페이지 GraphQL 캐시 → `TweetResultByRestId` → 공개 syndication
- 설정은 Shadow DOM. UI 언어 영 / 간체 / 번체 / 일 / 한, 브라우저 따름
- `Alt+S`로 설정. 라이트박스에서 `S`로 저장. `Shift+클릭`으로 직링크 복사

<p>
  <img src="docs/images/settings-dark.png" alt="트위터 다운로더 설정 (Lights Out)" width="360" />
  <img src="docs/images/settings-dim.png" alt="트위터 파일 이름 템플릿 (Dim)" width="360" />
  <img src="docs/images/settings-light.png" alt="트위터 다운로드 기록 (Light)" width="360" />
  <img src="docs/images/settings-download.png" alt="Twitter / X 다운로드 옵션 (Lights Out)" width="360" />
</p>

## 자주 묻는 질문

**트위터 원본 이미지는 어떻게 받나요?**  
사진 위에 마우스를 올리고 overlay를 클릭하세요. 타임라인 썸네일이 아니라 orig CDN을 씁니다.

**Twitter 동영상을 MP4로 받으려면?**  
동영상의 같은 버튼. 게시물에 여러 비트레이트가 있으면 `video.twimg.com`에서 가장 높은 것을 고릅니다.

**여러 장을 한 번에 저장할 수 있나요?**  
동작 바의 **Save All** (그 게시물에 켜 둔 미디어가 2개 이상일 때).

**타임라인을 서버로 보내나요?**  
보내지 않습니다. [PRIVACY.md](PRIVACY.md).

## 라이선스

[MIT](LICENSE). X Corp.와 무관합니다.
