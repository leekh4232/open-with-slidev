# Open with Slidev for Claude 작업 지침

Claude Code 플러그인 저장소. 마크다운 덱을 Slidev로 띄우고 내보냄. 빌드 도구와 npm 의존성 없이 순수 Node로 동작함

## 구조

| 경로 | 내용 |
|:--|:--|
| `.claude-plugin/` | `plugin.json`(이름 · 버전 · 설정 · MCP 서버 실행 방법), `marketplace.json` |
| `server/mcp.js` | MCP 통신과 도구 정의 |
| `server/preview.js` | 미리보기 서버 실행 · 목록 · 중지 |
| `server/export.js` | 내보내기 |
| `server/slidev.js` | Slidev · 테마 찾기, 세션 간 잠금 |
| `server/decks.js` | 폴더에서 덱 찾기 |
| `hooks/register.tsx` | `/slidev-panel` 패널. MCP 서버의 도구를 바로 부름 |
| `types/index.d.ts` | 패널이 기억하는 값의 타입 |
| `skills/slidev/SKILL.md` | `/open-with-slidev-for-claude:slidev` 명령 |
| `docs/` | GitHub Pages 소개 페이지 |

## open-with-slidev와의 관계

- 아래 파일은 VS Code 확장 open-with-slidev 0.14.1에서 가져옴. 한쪽에서 Slidev 호환 문제를 고치면 다른 쪽도 확인함
  - `build-html.js`(원본 `build.js`), `encrypt.js`, `glob-fix.js`, `vite-cache.js`, `themes.json`
  - `slidev.js`의 프로젝트 · Slidev · 테마를 찾는 함수
- 저장 폴더 · 설정 · 포트 · 도구 이름은 확장과 공유하지 않음

## 작업 순서

1. `CHANGELOG.md`의 `## [미배포]`에 사용자가 체감하는 변화를 적음
2. 기능이나 설정이 바뀌면 `README.md`, `skills/slidev/SKILL.md`, `docs/index.html`, `server/mcp.js`의 도구 설명을 함께 맞춤
3. 검사와 시험을 실행함. 시험은 전역 Slidev와 Playwright가 필요함

   ```sh
   claude plugin validate .
   node --test
   claude plugin test .
   ```

4. `claude --plugin-dir .`로 실제 세션에서 확인함
5. 배포할 때 `plugin.json`의 `version`을 올리고 `## [미배포]`를 버전과 날짜로 바꿈

## 주의할 점

- macOS의 한글 경로를 NFC로 바꾸지 않음. 디스크 이름이 NFD인 폴더에서 HTML 내보내기가 실패함. `diskPath`로 디스크에 적힌 이름을 씀
- 패널 코드에서 `on`과 `$`를 다른 변수 이름으로 쓰지 않음. 검사에서 거부됨
- `register.tsx`가 기억하는 값의 모양을 바꾸면 `shape` 이름도 바꿈

## 문서 규칙

- `README.md`와 소개 페이지는 높임말, 나머지 문서는 개조식으로 씀
- 소개 페이지의 비교 수치는 직접 실행해 확인한 값만 씀. 토큰 절약률만 예외이며, Claude Code의 추정치이고 측정값이 아니라는 안내를 숫자와 같은 구간에 둠
- 소개 페이지의 슬라이드 그림은 이 플러그인으로 뽑은 실제 결과만 씀
- MCP 설정은 `plugin.json`에 둠. 루트에 `.mcp.json`을 두면 이 폴더에서 작업할 때 프로젝트 설정으로도 읽힘
- 표시 이름은 `Open with Slidev for Claude`, 플러그인 · 저장소 이름은 `open-with-slidev-for-claude`임. 이름에 `claude`가 있어 공식 제품으로 읽힌다는 검사 경고가 나오며, 알고 정한 이름이므로 그대로 둠. 공식 제품이 아니라는 안내를 README와 소개 페이지에서 빼지 않음
