# X Media Saver

[x.com](https://x.com) / [twitter.com](https://twitter.com)에서 **Twitter / X 이미지, 동영상, GIF, 여러 장 게시물을 원클릭 저장**하는 유저스크립트입니다. 타임라인·게시물·라이트박스의 각 미디어에 저장 버튼, 여러 장에는 **Save All**. 버튼과 설정은 X Light / Dim / Lights Out를 따릅니다.

이 Greasy Fork 페이지의 초록 버튼으로 설치하세요. 먼저 스크립트 관리자가 필요합니다: [Tampermonkey](https://www.tampermonkey.net/), [Violentmonkey](https://violentmonkey.github.io/), Greasemonkey, AdGuard Extra, Userscripts (Safari).

![타임라인 버튼](https://raw.githubusercontent.com/Shirolin/x-media-saver/release/docs/images/feed-overlay.png)

## 기능

- 타임라인, 게시물, 라이트박스에서 Twitter 원본 이미지(orig), 동영상, GIF 저장
- 여러 장·여러 동영상 게시물을 **Save All**로 한꺼번에 저장
- 이미지, 동영상, GIF를 따로 켜고 끌 수 있음
- 네 모서리와 0–96px 여백으로 다른 스크립트와 겹치지 않게
- 원본 / JPG / WebP — JPG와 WebP는 **기기에서** 다시 인코딩
- 게시물에 있으면 최고 비트레이트 MP4
- 파일 이름 템플릿과 다운로드 기록 (Twitter Click'n'Save JSON 가져오기 가능)
- 설정: `Alt+S`. 라이트박스: `S`로 저장. `Shift+클릭`으로 직링크 복사

![설정](https://raw.githubusercontent.com/Shirolin/x-media-saver/release/docs/images/settings-dark.png)

## 권한

`x.com`과 `twitter.com`에서만 실행됩니다. X 탭이 **이미 보낸** GraphQL을 관찰한 뒤 Twimg CDN에서 `GM_xmlhttpRequest`로 미디어를 받습니다.

`@connect *`는 `pbs.twimg.com`, `video.twimg.com`, `cdn.syndication.twimg.com`과 **함께** 적혀 있습니다. Tampermonkey는 동영상 호스트가 바뀔 때 “모든 도메인 항상 허용”을 보여 주려면 와일드카드가 필요합니다. 코드는 클릭한 게시물에서 해석한 URL만 요청합니다.

통계 없음, 계정 없음, 타임라인을 원격으로 보내지 않습니다. 정책: [PRIVACY.md](https://github.com/Shirolin/x-media-saver/blob/release/PRIVACY.md).

## 소스

TypeScript 소스, 변경 기록, issue: [github.com/Shirolin/x-media-saver](https://github.com/Shirolin/x-media-saver). 버그는 GitHub에 알려 주세요.

도움이 되었다면: [Afdian](https://ifdian.net/a/shirolin) · [Ko-fi](https://ko-fi.com/shirolin)

X Corp.와 무관합니다. X와 Twitter는 X Corp.의 상표입니다.
