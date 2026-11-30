import { app } from './server/app.js';

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`VoiceMap 서버가 http://localhost:${PORT} 에서 실행 중입니다.`);
  console.log(`브라우저에서 http://localhost:${PORT} 을 열어주세요.`);
});
