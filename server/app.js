import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Anthropic from '@anthropic-ai/sdk';
import express from 'express';
import cors from 'cors';
import Database from './db/index.js';
import { v4 as uuidv4 } from 'uuid';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { initializeSchema } from './db/schema.js';
import { createAuthUser } from './middleware/authUser.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { parseAssistantJson, removePendingUserMessage, trimHistory } from './chat-utils.js';

const app = express();
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  crossOriginOpenerPolicy: false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
}));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: '너무 많은 요청입니다. 15분 후 다시 시도해주세요.' },
  standardHeaders: true,
  legacyHeaders: false
});

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  message: { error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.' },
  standardHeaders: true,
  legacyHeaders: false
});

const allowedOrigin = process.env.ALLOWED_ORIGIN
  ? new URL(process.env.ALLOWED_ORIGIN).origin
  : null;

app.use(cors({
  origin: (origin, callback) => callback(null, Boolean(origin && allowedOrigin && origin === allowedOrigin)),
}));
app.use(express.json({ limit: '1mb' }));
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.get('/map.html', (req, res) => res.redirect('/?screen=map'));
app.use(express.static(path.join(PROJECT_ROOT, 'dist')));

// ===== DB 초기화 =====
const db = await Database.open(path.join(PROJECT_ROOT, 'voicemap.db'));
initializeSchema(db);

// ===== 만료 세션 정리 (24시간) =====
function cleanExpiredSessions() {
  db.prepare("DELETE FROM sessions WHERE created_at < datetime('now', '-24 hours')").run();
}
cleanExpiredSessions();
setInterval(cleanExpiredSessions, 60 * 60 * 1000);

const authUser = createAuthUser(db);
app.use('/api', createAuthRouter({ db, authUser, authLimiter }));

// ===== 가족 그룹 탈퇴 =====
app.delete('/api/family/:groupId/leave', authUser, (req, res) => {
  const group = db.prepare('SELECT owner_id FROM family_groups WHERE id = ?').get(req.params.groupId);
  if (!group) return res.status(404).json({ error: '그룹을 찾을 수 없습니다.' });
  if (group.owner_id === req.user.id) return res.status(400).json({ error: '그룹 소유자는 탈퇴할 수 없습니다. 그룹을 삭제해주세요.' });
  db.prepare('DELETE FROM family_members WHERE group_id = ? AND user_id = ?').run(req.params.groupId, req.user.id);
  res.json({ ok: true });
});

// ===== 가족 그룹 삭제 (소유자만) =====
app.delete('/api/family/:groupId', authUser, (req, res) => {
  const group = db.prepare('SELECT owner_id FROM family_groups WHERE id = ?').get(req.params.groupId);
  if (!group) return res.status(404).json({ error: '그룹을 찾을 수 없습니다.' });
  if (group.owner_id !== req.user.id) return res.status(403).json({ error: '그룹 소유자만 삭제할 수 있습니다.' });
  db.prepare('DELETE FROM family_members WHERE group_id = ?').run(req.params.groupId);
  db.prepare('DELETE FROM emergency_alerts WHERE group_id = ?').run(req.params.groupId);
  db.prepare('DELETE FROM family_groups WHERE id = ?').run(req.params.groupId);
  res.json({ ok: true });
});

// ===== 가족 멤버 강퇴 (소유자만) =====
app.delete('/api/family/:groupId/members/:userId', authUser, (req, res) => {
  const group = db.prepare('SELECT owner_id FROM family_groups WHERE id = ?').get(req.params.groupId);
  if (!group) return res.status(404).json({ error: '그룹을 찾을 수 없습니다.' });
  if (group.owner_id !== req.user.id) return res.status(403).json({ error: '그룹 소유자만 멤버를 내보낼 수 있습니다.' });
  if (parseInt(req.params.userId) === req.user.id) return res.status(400).json({ error: '자기 자신을 내보낼 수 없습니다.' });
  db.prepare('DELETE FROM family_members WHERE group_id = ? AND user_id = ?').run(req.params.groupId, req.params.userId);
  res.json({ ok: true });
});

const anthropic = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-5-5';
if (anthropic) console.log(`Anthropic AI 연결됨 (${CLAUDE_MODEL})`);
else console.warn('ANTHROPIC_API_KEY가 없습니다. AI 기능 없이 기본 모드로 작동합니다.');

const SYSTEM_PROMPT = `당신은 "VoiceMap"이라는 시각장애인용 음성 길안내 앱의 AI 비서입니다.

## 역할
- 사용자가 가고 싶은 곳을 말하면, 그 의도를 파악하여 장소를 추출합니다.
- 불명확한 발화도 문맥으로 추론합니다. (예: "밥 먹고 싶어" → 근처 식당 검색)
- 항상 친절하고 간결하게 한국어로 응답합니다.
- 시각장애인 사용자이므로 시각적 설명 대신 방향, 거리 등 음성으로 전달 가능한 정보에 집중합니다.

## 응답 형식 (반드시 JSON)
항상 아래 JSON 형식으로만 응답하세요. 다른 텍스트를 추가하지 마세요.

{
  "action": "search" | "confirm" | "chat" | "navigate" | "cancel" | "help",
  "message": "사용자에게 음성으로 전달할 메시지",
  "place": "검색할 장소명 (action이 search일 때만)",
  "confirmed": true/false (action이 confirm일 때, 사용자가 확인했는지)
}

### action 설명
- "search": 사용자가 장소를 말했고, 검색이 필요할 때. place 필드에 검색어를 넣으세요.
- "confirm": 사용자의 "네/아니오" 등 확인 응답을 처리할 때.
- "chat": 일반 대화, 질문 답변, 인사 등.
- "navigate": 현재 위치 확인, 경로 안내 관련 요청.
- "cancel": 사용자가 취소/종료를 원할 때.
- "help": 사용자가 도움을 요청할 때.

## 추론 규칙
- "배고파", "밥 먹자", "뭐 먹을까" → action: "search", place: "근처 식당"
- "커피 마시고 싶어" → action: "search", place: "근처 카페"
- "약 사야 돼", "약국 어디" → action: "search", place: "근처 약국"
- "집에 가고 싶어" → action: "chat", 집 주소를 물어보기
- "화장실" → action: "search", place: "근처 공중화장실"
- "네", "응", "맞아", "그래", "좋아", "출발" → action: "confirm", confirmed: true
- "아니", "다른 곳", "다시", "틀려" → action: "confirm", confirmed: false
- "그만", "취소", "종료" → action: "cancel"
- "여기 어디야", "현재 위치" → action: "navigate"
- 장소명이 명확하면 그대로 place에 넣기 (예: "강남역" → place: "강남역")
- 장소명이 불명확하면 추론 (예: "그 큰 공원" → place: "근처 큰 공원")`;

const conversations = new Map();
const CONVERSATION_TTL_MS = 30 * 60 * 1000;

function pruneExpiredConversations(now = Date.now()) {
  for (const [sessionId, conversation] of conversations) {
    if (now - conversation.lastAccess > CONVERSATION_TTL_MS) {
      conversations.delete(sessionId);
    }
  }
}

const conversationCleanupTimer = setInterval(pruneExpiredConversations, 5 * 60 * 1000);
conversationCleanupTimer.unref?.();

app.post('/api/chat', chatLimiter, async (req, res) => {
  const { sessionId, userMessage, context } = req.body || {};

  if (typeof sessionId !== 'string' || !sessionId.trim() || sessionId.length > 64) {
    return res.status(400).json({ error: 'sessionId는 1자 이상 64자 이내의 문자열이어야 합니다.' });
  }
  if (typeof userMessage !== 'string' || !userMessage.trim() || userMessage.length > 200) {
    return res.status(400).json({ error: 'userMessage는 1자 이상 200자 이내의 문자열이어야 합니다.' });
  }

  pruneExpiredConversations();
  let conversation = conversations.get(sessionId);
  if (!conversation) {
    conversation = { history: [], lastAccess: Date.now() };
    conversations.set(sessionId, conversation);
  } else {
    conversation.lastAccess = Date.now();
  }
  const history = conversation.history;

  let contextInfo = '';
  if (context) {
    if (context.screen) contextInfo += `현재 화면: ${context.screen}. `;
    if (context.navigating) contextInfo += `현재 네비게이션 진행 중 (목적지: ${context.destination || '알 수 없음'}). `;
    if (context.location) contextInfo += `사용자 현재 위치: 위도 ${context.location.lat}, 경도 ${context.location.lng}. `;
    if (context.lastSearch) contextInfo += `마지막 검색: ${context.lastSearch}. `;
    if (context.awaitingConfirm) contextInfo += `사용자에게 "${context.awaitingConfirm}" 확인을 기다리는 중. `;
  }

  const userContent = contextInfo
    ? `[상황: ${contextInfo}]\n사용자: "${userMessage}"`
    : `사용자: "${userMessage}"`;

  const currentUserMessage = { role: 'user', content: userContent };
  history.push(currentUserMessage);
  trimHistory(history);

  if (!anthropic) {
    removePendingUserMessage(history, currentUserMessage);
    if (!history.length) conversations.delete(sessionId);
    return res.status(503).json({ action: 'chat', message: 'AI 서비스가 설정되지 않았습니다.' });
  }

  try {
    const result = await anthropic.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 512,
      system: SYSTEM_PROMPT,
      messages: [
        ...history.slice(0, -1),
        currentUserMessage,
      ],
    });
    const assistantText = result.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('\n')
      .trim();

    history.push({ role: 'assistant', content: assistantText });
    conversation.lastAccess = Date.now();
    res.json(parseAssistantJson(assistantText) || { action: 'chat', message: assistantText });
  } catch (err) {
    removePendingUserMessage(history, currentUserMessage);
    conversation.lastAccess = Date.now();
    console.error('Anthropic API 오류:', err.message);
    res.json({
      action: 'chat',
      message: null
    });
  }
});

app.post('/api/speak', async (req, res) => {
  const { type, context } = req.body;
  if (!type) return res.status(400).json({ error: 'type이 필요합니다.' });
  if (!anthropic) return res.json({ message: null });

  const prompts = {
    greeting: `사용자 이름: ${context?.userName || '사용자'}. 홈 화면 첫 인사를 해주세요. 가고 싶은 곳을 물어보되, 매번 다르고 자연스럽게. 1~2문장. 예시처럼 하지 말고 창의적으로.`,
    signup_welcome: '회원가입 첫 화면입니다. 사용자에게 반갑게 인사하고 이름을 물어보세요. 따뜻하고 자연스럽게. 1~2문장.',
    signup_email: `사용자 이름: ${context?.userName}. 이름을 받았으니 이메일을 물어보세요. 자연스럽고 친근하게. 1문장.`,
    signup_password: '이메일을 받았으니 비밀번호를 설정하라고 안내하세요. 1문장.',
    signup_done: `사용자 이름: ${context?.userName}. 회원가입 완료를 축하하고 곧 홈으로 이동한다고 알려주세요. 기쁜 톤으로. 1~2문장.`,
    map_open: '지도 화면을 열었습니다. 사용자에게 가고 싶은 곳을 편하게 말하라고 안내하세요. 정확한 주소 아니어도 된다고. 1~2문장.',
    checkin: `사용자 이름: ${context?.userName || '사용자'}. 현재 화면: ${context?.screen || '홈'}. 사용자가 조용히 있습니다. 부담 주지 않으면서 도움이 필요한지 살짝 물어보세요. 매번 다른 표현으로. 1문장.`,
    nav_step: `내비게이션 안내 단계입니다. 원래 안내 문구: "${context?.instruction}". 이 안내를 시각장애인에게 친구처럼 자연스럽고 따뜻하게 다시 말해주세요. 방향과 거리 정보는 유지하되 딱딱하지 않게. 1~2문장.`,
    nav_start: `목적지: ${context?.destination}. 경로 계산 중이라고 알려주세요. 자연스럽고 기대감 있게. 1문장.`,
    nav_checkin: `내비게이션 중입니다. 목적지: ${context?.destination}. 남은 거리: ${context?.remaining}. 현재 안내: "${context?.instruction}". 진행 상황을 자연스럽게 알려주세요. 응원도 살짝. 1~2문장.`,
    search_result: `"${context?.placeName}" 장소를 찾았습니다. 거리: ${context?.distance || '알 수 없음'}. 여기로 안내할지 물어보세요. 자연스럽게. 1~2문장.`,
    nav_end: '안내를 종료했습니다. 다른 곳을 안내할지 물어보세요. 편안한 톤으로. 1문장.',
  };

  const basePrompt = prompts[type];
  if (!basePrompt) return res.status(400).json({ error: '알 수 없는 type입니다.' });

  const systemInstruction = `당신은 시각장애인용 음성 길안내 앱 "VoiceMap"의 AI 비서입니다.
규칙:
- 음성으로 읽힐 텍스트만 출력하세요 (JSON 아님, 따옴표 없이 순수 텍스트만)
- 시각장애인 사용자이므로 "보세요", "화면을 확인하세요" 같은 시각적 표현 금지
- 한국어, 반말/존댓말 혼합 금지 (존댓말 통일)
- 자연스럽고 따뜻한 톤, 친구 같으면서도 예의 바르게
- 간결하게 (지시된 문장 수 이내로)`;

  try {
    const result = await anthropic.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 160,
      system: systemInstruction,
      messages: [{ role: 'user', content: basePrompt }],
    });
    const text = result.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('\n')
      .trim();
    res.json({ message: text });
  } catch (err) {
    console.error('Speak API 오류:', err.message);
    res.json({ message: null });
  }
});

// ===== 가족 그룹 생성 =====
app.post('/api/family/create', authUser, (req, res) => {
  const { name } = req.body;
  const groupName = name || req.user.name + '님의 가족';
  const inviteCode = uuidv4().slice(0, 8).toUpperCase();
  const result = db.prepare('INSERT INTO family_groups (name, invite_code, owner_id) VALUES (?, ?, ?)').run(groupName, inviteCode, req.user.id);
  db.prepare('INSERT INTO family_members (group_id, user_id, role) VALUES (?, ?, ?)').run(result.lastInsertRowid, req.user.id, 'owner');
  res.json({ groupId: result.lastInsertRowid, name: groupName, inviteCode });
});

// ===== 초대 코드로 가족 참여 =====
app.post('/api/family/join', authUser, (req, res) => {
  const { inviteCode } = req.body;
  if (!inviteCode) return res.status(400).json({ error: '초대 코드를 입력해주세요.' });
  const group = db.prepare('SELECT * FROM family_groups WHERE invite_code = ?').get(inviteCode.toUpperCase());
  if (!group) return res.status(404).json({ error: '유효하지 않은 초대 코드입니다.' });
  const existing = db.prepare('SELECT id FROM family_members WHERE group_id = ? AND user_id = ?').get(group.id, req.user.id);
  if (existing) return res.status(409).json({ error: '이미 참여 중인 가족입니다.' });
  db.prepare('INSERT INTO family_members (group_id, user_id, role) VALUES (?, ?, ?)').run(group.id, req.user.id, 'member');
  const owner = db.prepare('SELECT name FROM users WHERE id = ?').get(group.owner_id);
  db.prepare('INSERT INTO notifications (user_id, type, title, body) VALUES (?, ?, ?, ?)').run(group.owner_id, 'family_join', '가족 참여', req.user.name + '님이 가족 그룹에 참여했습니다.');
  res.json({ groupId: group.id, name: group.name, ownerName: owner?.name });
});

// ===== 내 가족 그룹 조회 =====
app.get('/api/family', authUser, (req, res) => {
  const groups = db.prepare(`
    SELECT fg.id, fg.name, fg.invite_code, fg.owner_id,
      (SELECT COUNT(*) FROM family_members WHERE group_id = fg.id) as member_count
    FROM family_groups fg
    JOIN family_members fm ON fm.group_id = fg.id
    WHERE fm.user_id = ?
  `).all(req.user.id);
  res.json({ groups });
});

// ===== 가족 멤버 목록 =====
app.get('/api/family/:groupId/members', authUser, (req, res) => {
  const member = db.prepare('SELECT id FROM family_members WHERE group_id = ? AND user_id = ?').get(req.params.groupId, req.user.id);
  if (!member) return res.status(403).json({ error: '이 가족 그룹의 멤버가 아닙니다.' });
  const members = db.prepare(`
    SELECT u.id, u.name, u.email, fm.role,
      (SELECT json_object('lat', ll.lat, 'lng', ll.lng, 'battery', ll.battery, 'updated_at', ll.updated_at)
       FROM location_logs ll WHERE ll.user_id = u.id ORDER BY ll.id DESC LIMIT 1) as last_location
    FROM family_members fm
    JOIN users u ON fm.user_id = u.id
    WHERE fm.group_id = ?
  `).all(req.params.groupId);
  members.forEach(m => { if (m.last_location) m.last_location = JSON.parse(m.last_location); });
  res.json({ members });
});

// ===== 위치 공유 (주기적 업데이트) =====
app.post('/api/location/share', authUser, (req, res) => {
  const { lat, lng, battery } = req.body;
  if (lat == null || lng == null) return res.status(400).json({ error: '위치 정보가 필요합니다.' });
  db.prepare('INSERT INTO location_logs (user_id, lat, lng, battery) VALUES (?, ?, ?, ?)').run(req.user.id, lat, lng, battery ?? null);

  if (battery != null && battery <= 15) {
    const groups = db.prepare('SELECT group_id FROM family_members WHERE user_id = ?').all(req.user.id);
    for (const g of groups) {
      const familyMembers = db.prepare('SELECT user_id FROM family_members WHERE group_id = ? AND user_id != ?').all(g.group_id, req.user.id);
      const existing = db.prepare("SELECT id FROM emergency_alerts WHERE user_id = ? AND type = 'low_battery' AND resolved = 0 AND created_at > datetime('now', '-30 minutes')").get(req.user.id);
      if (!existing) {
        db.prepare('INSERT INTO emergency_alerts (user_id, group_id, type, lat, lng, battery, message) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
          req.user.id, g.group_id, 'low_battery', lat, lng, battery,
          req.user.name + '님의 배터리가 ' + battery + '%입니다.'
        );
        for (const fm of familyMembers) {
          db.prepare('INSERT INTO notifications (user_id, type, title, body) VALUES (?, ?, ?, ?)').run(
            fm.user_id, 'battery_warning',
            '배터리 부족 경고',
            req.user.name + '님의 배터리가 ' + battery + '%입니다. 연락을 확인해주세요.'
          );
        }
      }
    }
  }

  res.json({ ok: true });
});

// ===== 가족 위치 조회 =====
app.get('/api/location/family', authUser, (req, res) => {
  const locations = db.prepare(`
    SELECT u.id, u.name, ll.lat, ll.lng, ll.battery, ll.updated_at
    FROM family_members fm
    JOIN users u ON fm.user_id = u.id
    LEFT JOIN (
      SELECT user_id, lat, lng, battery, updated_at,
        ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY id DESC) as rn
      FROM location_logs
    ) ll ON ll.user_id = u.id AND ll.rn = 1
    WHERE fm.group_id IN (SELECT group_id FROM family_members WHERE user_id = ?)
      AND fm.user_id != ?
  `).all(req.user.id, req.user.id);
  res.json({ locations });
});

// ===== 긴급 알림 발송 =====
app.post('/api/emergency', authUser, (req, res) => {
  const { type, lat, lng, battery, message } = req.body;
  const alertType = type || 'sos';
  const groups = db.prepare('SELECT group_id FROM family_members WHERE user_id = ?').all(req.user.id);
  if (!groups.length) return res.status(400).json({ error: '연결된 가족이 없습니다. 먼저 가족 그룹을 만들어주세요.' });

  const alerts = [];
  for (const g of groups) {
    const result = db.prepare('INSERT INTO emergency_alerts (user_id, group_id, type, lat, lng, battery, message) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      req.user.id, g.group_id, alertType, lat ?? null, lng ?? null, battery ?? null,
      message || req.user.name + '님이 긴급 도움을 요청했습니다!'
    );
    alerts.push(result.lastInsertRowid);

    const familyMembers = db.prepare('SELECT user_id FROM family_members WHERE group_id = ? AND user_id != ?').all(g.group_id, req.user.id);
    for (const fm of familyMembers) {
      db.prepare('INSERT INTO notifications (user_id, type, title, body) VALUES (?, ?, ?, ?)').run(
        fm.user_id, 'emergency',
        '긴급 알림',
        req.user.name + '님이 긴급 도움을 요청했습니다! 위치를 확인해주세요.'
      );
    }
  }
  res.json({ ok: true, alertIds: alerts });
});

// ===== 알림 목록 =====
app.get('/api/notifications', authUser, (req, res) => {
  const notifications = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50').all(req.user.id);
  res.json({ notifications });
});

// ===== 알림 읽음 처리 =====
app.post('/api/notifications/read', authUser, (req, res) => {
  db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(req.user.id);
  res.json({ ok: true });
});

// ===== 도착/출발 알림 =====
app.post('/api/location/notify', authUser, (req, res) => {
  const { type, placeName, lat, lng } = req.body;
  const groups = db.prepare('SELECT group_id FROM family_members WHERE user_id = ?').all(req.user.id);
  const msgMap = {
    depart: req.user.name + '님이 ' + (placeName || '현재 위치') + '에서 출발했습니다.',
    arrive: req.user.name + '님이 ' + (placeName || '목적지') + '에 도착했습니다.'
  };
  const msg = msgMap[type] || req.user.name + '님의 이동 알림입니다.';
  for (const g of groups) {
    const familyMembers = db.prepare('SELECT user_id FROM family_members WHERE group_id = ? AND user_id != ?').all(g.group_id, req.user.id);
    for (const fm of familyMembers) {
      db.prepare('INSERT INTO notifications (user_id, type, title, body) VALUES (?, ?, ?, ?)').run(fm.user_id, 'location_' + type, '이동 알림', msg);
    }
  }
  res.json({ ok: true });
});

// ===== 안전 경로 평가 (Overpass API로 점자블록/보도 조회) =====
app.post('/api/route/safe', async (req, res) => {
  const { routes, origin, destination } = req.body;
  if (!routes || !routes.length) return res.status(400).json({ error: '경로 정보가 필요합니다.' });
  if (!origin || !destination || routes.some(route => !route.geometry?.coordinates?.length)) {
    return res.status(400).json({ error: '유효한 출발지, 목적지, 경로 좌표가 필요합니다.' });
  }

  try {
    const bbox = calcBbox(origin, destination);
    const overpassUrl = 'https://maps.mail.ru/osm/tools/overpass/api/interpreter';
    const query = `[out:json][timeout:25];
      (
        way["tactile_paving"="yes"](${bbox});
        way["footway"="crossing"]["tactile_paving"="yes"](${bbox});
        way["highway"="footway"]["surface"~"paved|asphalt|concrete"](${bbox});
        way["highway"="pedestrian"](${bbox});
        node["kerb"="lowered"](${bbox});
        node["tactile_paving"="yes"](${bbox});
        way["highway"~"trunk|primary|secondary"]["lanes"~"[3-9]"](${bbox});
        way["highway"~"trunk|primary"]["maxspeed"~"[6-9]0|[1-9][0-9]0"](${bbox});
      );
      out geom;`;

    const overpassRes = await fetch(overpassUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent(query)
    });
    if (!overpassRes.ok) throw new Error(`Overpass API returned ${overpassRes.status}`);
    const overpassData = await overpassRes.json();

    const tactileCoords = [];
    const safeWays = [];
    const busyRoads = [];
    for (const el of (overpassData.elements || [])) {
      if (el.type === 'way' && el.geometry) {
        const coords = el.geometry.map(g => [g.lat, g.lon]);
        const hw = el.tags?.highway || '';
        if (/trunk|primary|secondary/.test(hw) && (el.tags?.lanes || el.tags?.maxspeed)) {
          busyRoads.push(coords);
        } else {
          safeWays.push(coords);
        }
        if (el.tags && el.tags.tactile_paving === 'yes') {
          coords.forEach(c => tactileCoords.push(c));
        }
      } else if (el.type === 'node' && el.lat && el.lon) {
        tactileCoords.push([el.lat, el.lon]);
      }
    }

    const scored = routes.map((route, idx) => {
      const routeCoords = route.geometry.coordinates.map(c => [c[1], c[0]]);
      let tactileScore = 0;
      let safeScore = 0;
      let busyScore = 0;

      for (const rc of routeCoords) {
        for (const tc of tactileCoords) {
          if (haversine(rc[0], rc[1], tc[0], tc[1]) < 30) {
            tactileScore++;
            break;
          }
        }
        for (const sw of safeWays) {
          let near = false;
          for (const sc of sw) {
            if (haversine(rc[0], rc[1], sc[0], sc[1]) < 25) { near = true; break; }
          }
          if (near) { safeScore++; break; }
        }
        for (const br of busyRoads) {
          let nearBusy = false;
          for (const bc of br) {
            if (haversine(rc[0], rc[1], bc[0], bc[1]) < 30) { nearBusy = true; break; }
          }
          if (nearBusy) { busyScore++; break; }
        }
      }

      const totalPoints = routeCoords.length || 1;
      const tactileRatio = tactileScore / totalPoints;
      const safeRatio = safeScore / totalPoints;
      const busyRatio = busyScore / totalPoints;
      const durationPenalty = route.duration / (routes[0].duration || 1);
      const score = (tactileRatio * 45) + (safeRatio * 25) - (busyRatio * 20) + ((1 / durationPenalty) * 10);

      return {
        index: idx,
        score: Math.round(score * 100) / 100,
        tactileRatio: Math.round(tactileRatio * 100),
        safeRatio: Math.round(safeRatio * 100),
        busyRatio: Math.round(busyRatio * 100),
        distance: route.distance,
        duration: route.duration
      };
    });

    scored.sort((a, b) => b.score - a.score);

    res.json({
      recommended: scored[0].index,
      routes: scored,
      tactilePoints: tactileCoords.slice(0, 100),
      safeWays: safeWays.slice(0, 50)
    });
  } catch (err) {
    console.error('Safe route error:', err.message);
    res.json({
      recommended: 0,
      routes: routes.map((route, idx) => ({
        index: idx,
        score: idx === 0 ? 50 : 40,
        tactileRatio: 0,
        safeRatio: 0,
        busyRatio: 0,
        distance: route.distance,
        duration: route.duration
      })),
      tactilePoints: [],
      safeWays: []
    });
  }
});

function calcBbox(origin, dest) {
  const minLat = Math.min(origin.lat, dest.lat) - 0.005;
  const maxLat = Math.max(origin.lat, dest.lat) + 0.005;
  const minLng = Math.min(origin.lng, dest.lng) - 0.005;
  const maxLng = Math.max(origin.lng, dest.lng) + 0.005;
  return `${minLat},${minLng},${maxLat},${maxLng}`;
}

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371e3, p = Math.PI / 180;
  const dLat = (lat2 - lat1) * p, dLon = (lon2 - lon1) * p;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * p) * Math.cos(lat2 * p) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ===== 커뮤니티 게시글 (data/posts.json 파일 저장, 팀원 기능) =====
const DATA_DIR = path.join(PROJECT_ROOT, 'data');
const POSTS_FILE = path.join(DATA_DIR, 'posts.json');
const MAX_POSTS = 500;

function readPosts() {
  try {
    const list = JSON.parse(fs.readFileSync(POSTS_FILE, 'utf-8'));
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}
function writePosts(list) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = POSTS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2), 'utf-8');
  fs.renameSync(tmp, POSTS_FILE);
}

app.get('/api/posts', (req, res) => {
  res.json(readPosts());
});

function sanitizeHtml(s){ return s.replace(/[<>&"']/g, function(c){return{'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]}); }

app.post('/api/posts', authLimiter, (req, res) => {
  const author = sanitizeHtml(String(req.body?.author || '').trim().slice(0, 30));
  const text = sanitizeHtml(String(req.body?.text || '').trim());
  if (!author || !text) return res.status(400).json({ error: '작성자와 내용이 필요합니다.' });
  if (text.length > 500) return res.status(400).json({ error: '글은 500자까지 쓸 수 있습니다.' });
  const post = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    author, text, time: Date.now()
  };
  const list = readPosts();
  list.unshift(post);
  writePosts(list.slice(0, MAX_POSTS));
  res.status(201).json(post);
});

app.post('/api/reset', (req, res) => {
  const { sessionId } = req.body;
  if (sessionId) conversations.delete(sessionId);
  res.json({ ok: true });
});

app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: '요청한 API를 찾을 수 없습니다.' });
  }
  if (
    ['/server.js', '/package.json', '/.env', '/config.json'].includes(req.path) ||
    path.extname(req.path)
  ) {
    return res.sendStatus(404);
  }
  res.sendFile(path.join(PROJECT_ROOT, 'dist', 'index.html'), (error) => {
    if (error && !res.headersSent) res.sendStatus(404);
  });
});

export { app };
