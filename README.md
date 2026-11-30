# two-beats
2026 연암 AI 해커톤 · 이박투

## 프로젝트 구조

- `src/react-app.jsx`: React 앱과 화면 컴포넌트
- `src/services/`: 인증·가족·커뮤니티 API, 지도 검색·경로 유틸리티
- `src/hooks/`: 음성 입출력과 화면 읽기 접근성 훅
- `server.js`: 서버 시작 및 포트 바인딩
- `server/app.js`: Express 설정과 기능별 라우터 연결
- `server/routes/`: URL, 인증 미들웨어, 컨트롤러 연결
- `server/controllers/`: 인증·계정 요청 처리
- `server/db/`: SQLite 어댑터와 스키마 초기화
- `server/middleware/`: 인증 미들웨어
- `css/`, `index.html`: 웹 클라이언트 스타일과 진입점
- `sound-road-map/`: 독립 Expo 모바일 앱

## 웹 서버 실행

프로젝트 루트에서 다음 명령을 실행한 뒤 `http://localhost:3000`을 엽니다.

```bash
npm install
npm start
```

현재 React 화면은 Babel/React CDN으로 실행하며, 서버는 `css/`, `src/` 경로의 정적 자원을 제공합니다. 서버 API와 DB, 설정 파일은 정적 경로에서 제공하지 않습니다. `/map.html`은 React 앱의 지도 화면으로 이동합니다.

모바일 앱 실행 방법은 [`sound-road-map/README.md`](./sound-road-map/README.md)를 참고하세요.
