# slidev-deck

Claude Code에서 마크다운 파일을 [Slidev](https://sli.dev) 슬라이드로 띄우고 HTML · PDF · PPTX · PNG로 내보내는 플러그인입니다. 데스크톱 앱과 CLI에서 쓸 수 있고, VS Code는 필요하지 않습니다.

## 설치

먼저 Node.js 22.12 이상과 Slidev를 설치합니다.

```sh
npm install -g @slidev/cli @slidev/theme-default
```

PDF · PPTX · PNG · Markdown으로 내보내려면 Playwright도 설치합니다.

```sh
npm install -g playwright-chromium
```

그다음 Claude Code에서 아래 두 줄을 차례로 입력합니다.

```
/plugin marketplace add leekh4232/slidev-deck
/plugin install slidev-deck@slidev-deck
```

## 사용법

말로 요청하거나 `/slidev-deck:slidev` 명령을 씁니다.

- "lecture.md 슬라이드로 열어 줘"
- "띄워 둔 슬라이드 목록 보여 줘"
- "이 덱을 PDF로 내보내 줘. 비밀번호는 1234로"
- "미리보기 꺼 줘"

데스크톱 앱에서는 앱 안의 브라우저에, CLI에서는 기본 브라우저에 미리보기가 열립니다. md 파일을 고치면 화면에 바로 반영됩니다.

## 도구

| 도구 | 하는 일 |
|:--|:--|
| `slidev_open` | 덱을 띄우고 주소를 돌려줍니다. 덱마다 포트를 하나씩 씁니다 |
| `slidev_list` | 이 컴퓨터의 모든 Claude 세션에서 띄운 덱을 보여 줍니다 |
| `slidev_stop` | 덱 하나의 서버를 끕니다 |
| `slidev_export` | 덱 옆에 `html` · `pdf` · `pptx` · `png` · `md`로 저장합니다 |
| `slidev_themes` | 내장 테마 32종의 이름을 보여 줍니다 |

## 플러그인 없이 쓸 때와의 차이

| 이럴 때 | 플러그인 없이 | slidev-deck |
|:--|:--|:--|
| 월간 보고서를 메일로 보낼 때 | 파일 38개가 든 폴더가 생기고, 웹 서버가 있어야 열립니다 | HTML 파일 1개만 첨부하면 더블클릭으로 열립니다 |
| 발표 직전에 디자인을 바꿀 때 | 새 테마를 따로 설치해야 슬라이드가 열립니다 | 내장 테마 32종은 이름만 바꾸면 알아서 받습니다 |
| 조별 과제 자료를 여러 개 열 때 | 어느 주소가 어느 자료인지 직접 찾아야 합니다 | 열어 둔 자료와 주소를 목록으로 보여 줍니다 |
| 대외비 자료를 PDF로 보낼 때 | 다른 프로그램으로 암호를 걸어야 합니다 | PDF로 저장하면서 비밀번호까지 설정합니다 |
| `[영업팀] 회의` 폴더에서 만들 때 | 직접 만든 컴포넌트가 빠진 채 저장됩니다 | 컴포넌트까지 빠짐없이 저장됩니다 |

Slidev 53.0.0을 macOS에서 실행해 비교했습니다. 파일 수는 한 쪽짜리 슬라이드 기준입니다.

## 설정

| 설정 | 기본값 | 설명 |
|:--|:--|:--|
| 시작 포트 | `3130` | 쓰는 중이면 다음 빈 포트를 씁니다 |
| 기본 테마 | 비어 있음 | 프런트매터에 `theme`이 없는 덱에 씁니다. 내장 테마 이름이나 테마 폴더의 절대 경로를 적습니다 |

## 알아 둘 점

- 미리보기 서버는 띄운 세션이 끝나면 함께 꺼집니다. 다른 세션에서 같은 덱을 보고 있어도 꺼집니다.
- 내장 테마와 PDF 비밀번호 도구는 처음 쓸 때 npm에서 내려받으므로 인터넷이 필요합니다.
- 이미 있는 PDF · PPTX · Markdown 결과물은 묻지 않고 새로 만듭니다. Slidev로 만들지 않은 HTML과 다른 파일이 섞인 PNG 폴더는 덮어쓰기 전에 확인합니다.
- 웹(claude.ai/code)의 클라우드 세션에서는 미리보기를 볼 수 없습니다.
- VS Code 확장 [Open with Slidev](https://open-with-slidev.hossam.kr)의 AI 도구를 함께 켜 두면 Claude가 그쪽 도구를 고를 수 있습니다. 이 플러그인을 쓰려면 `/slidev-deck:slidev`로 요청하세요.

개인이 만든 MIT 라이선스 플러그인이며 Anthropic이나 Slidev의 공식 제품이 아닙니다.
