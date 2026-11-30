import 'dotenv/config';
import { app } from './app.js';

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`VoiceMap 서버가 http://localhost:${PORT} 에서 실행 중입니다.`);
});
