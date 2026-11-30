# VoiceMap

시각장애인을 위한 음성 기반 장소 검색 및 길 안내 웹앱입니다.

## 실행

필요 패키지는 `npm install`로 설치합니다. 개발 모드는 Vite와 Express를 함께 실행합니다.

```bash
npm install
npm run dev
```

브라우저에서 `http://localhost:5173`을 엽니다. 프로덕션 빌드와 Express 제공은 다음과 같습니다.

```bash
npm run build
npm start
```

프로덕션 서버는 `dist/`만 정적으로 제공하며, `server/`, 소스 코드, 설정, 데이터베이스 파일은 정적 공개 경로에 포함되지 않습니다. `GET /api/health`는 서버 연결 여부를 `{ "ok": true }`로 반환합니다.

## 환경변수

`.env` 파일 또는 배포 환경의 환경변수로 설정합니다. 비밀키는 저장소에 커밋하지 마세요.

| 변수 | 필수 | 기본값 | 설명 |
| --- | --- | --- | --- |
| `ANTHROPIC_API_KEY` | AI 기능 사용 시 | 없음 | Anthropic API 키 |
| `CLAUDE_MODEL` | 아니요 | `claude-sonnet-5-5` | Anthropic 모델 ID |
| `ALLOWED_ORIGIN` | 아니요 | 설정 안 함 | 허용할 단일 웹 Origin (예: `https://voicemap.example.com`). 미설정 시 CORS 교차 출처 허용 헤더를 보내지 않습니다. |
| `PORT` | 아니요 | `3000` | Express 포트 |

인증 및 대화 API 보호에는 `express-rate-limit`, 보안 헤더에는 `helmet`을 사용합니다. `/api/chat`은 IP당 1분에 20회까지 요청할 수 있습니다.

## 정적 파일 노출 확인

서버를 실행한 다음 아래 URL의 응답 코드가 `404`인지 확인합니다. PowerShell에서:

```powershell
curl.exe -s -o NUL -w "%{http_code}`n" http://localhost:3000/server.js
curl.exe -s -o NUL -w "%{http_code}`n" http://localhost:3000/package.json
curl.exe -s -o NUL -w "%{http_code}`n" http://localhost:3000/.env
```

정상이라면 세 요청 모두 `404`입니다. 페이지 진입은 `/`, 지도 진입 호환 경로는 `/map.html`이며, 클라이언트는 Vite/React 앱입니다.
