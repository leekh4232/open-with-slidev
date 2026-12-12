# slidev-deck 작업 지침

Claude Code 플러그인 저장소. 마크다운 덱을 Slidev로 띄우고 내보냄. 빌드 도구와 npm 의존성 없이 순수 Node로 동작함

## 구조

| 경로 | 내용 |
|:--|:--|
| `.claude-plugin/` | `plugin.json`(이름 · 버전 · 설정 · MCP 서버 실행 방법), `marketplace.json` |
| `server/mcp.js` | MCP 통신과 도구 정의 |
| `server/preview.js` | 미리보기 서버 실행 · 목록 · 중지 |
| `server/export.js` | 내보내기 |
| `server/slidev.js` | Slidev · 테마 찾기, 세션 간 잠금 |
| `skills/slidev/SKILL.md` | `/slidev-deck:slidev` 명령 |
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
   ```

4. `claude --plugin-dir .`로 실제 세션에서 확인함
5. 배포할 때 `plugin.json`의 `version`을 올리고 `## [미배포]`를 버전과 날짜로 바꿈

## 문서 규칙

- `README.md`와 소개 페이지는 높임말, 나머지 문서는 개조식으로 씀
- 소개 페이지의 비교 수치는 직접 실행해 확인한 값만 씀
- 소개 페이지의 슬라이드 그림은 이 플러그인으로 뽑은 실제 결과만 씀
- MCP 설정은 `plugin.json`에 둠. 루트에 `.mcp.json`을 두면 이 폴더에서 작업할 때 프로젝트 설정으로도 읽힘
- 플러그인 이름에 `claude`를 넣지 않음. 공식 제품으로 읽힌다는 검사 경고가 나옴
