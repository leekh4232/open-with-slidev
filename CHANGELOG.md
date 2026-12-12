# 변경 기록

## [0.1.1] - 2026-12-13

### 변경

- 이름을 slidev-deck에서 Open with Slidev for Claude로 바꿈. 이전 이름으로 설치했다면 지우고 `open-with-slidev-for-claude`로 다시 설치해야 함
- 명령이 `/open-with-slidev-for-claude:slidev`로 바뀜. `/slidev-panel`은 그대로임
- 소개 페이지 주소: https://open-with-slidev-for-claude.hossam.kr

## [0.1.0] - 2026-12-13

### 추가

- 덱마다 포트를 하나씩 쓰는 미리보기 서버(`slidev_open` · `slidev_list` · `slidev_stop`)
- HTML 한 파일 · PDF(비밀번호 가능) · PPTX · PNG · Markdown 내보내기(`slidev_export`)
- 내장 테마 32종 목록과 자동 내려받기(`slidev_themes`)
- `/slidev-deck:slidev` 명령
- 슬라이드 패널(`/slidev-panel`): 폴더 안의 덱마다 열기 · 보기 · 중지 · 내보내기 버튼
- 설정 2개: 시작 포트(`3130`), 기본 테마
- GitHub Pages 소개 페이지(`docs/`)
