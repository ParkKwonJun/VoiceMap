import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

export function createAuthController({ db }) {
  return {
    signup(req, res) {
      const { name, email, password } = req.body;
      if (!name || !email || !password) {
        return res.status(400).json({ error: '이름, 이메일, 비밀번호를 모두 입력해주세요.' });
      }
      if (name.trim().length < 2) {
        return res.status(400).json({ error: '이름은 2글자 이상이어야 합니다.' });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: '올바른 이메일 형식을 입력해주세요.' });
      }
      if (password.length < 4) {
        return res.status(400).json({ error: '비밀번호는 4자 이상이어야 합니다.' });
      }

      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existing) {
        return res.status(409).json({ error: '이미 사용 중인 이메일입니다.' });
      }

      const hashed = bcrypt.hashSync(password, 10);
      const result = db.prepare('INSERT INTO users (name, email, password) VALUES (?, ?, ?)').run(name, email, hashed);
      const token = uuidv4();
      db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, result.lastInsertRowid);

      res.json({ token, user: { id: result.lastInsertRowid, name, email } });
    },

    guest(req, res) {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const emailInput = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
      const email = emailInput || null;
      const requestedGuestId = req.body?.guestId;
      if (name.length < 2 || name.length > 50) {
        return res.status(400).json({ error: '이름은 2자 이상 50자 이하여야 합니다.' });
      }
      if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
        return res.status(400).json({ error: '올바른 이메일 형식을 입력해주세요.' });
      }
      if (requestedGuestId != null && (typeof requestedGuestId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedGuestId))) {
        return res.status(400).json({ error: '방문자 정보를 확인할 수 없습니다.' });
      }

      const guestId = requestedGuestId || uuidv4();
      const existingGuest = db.prepare('SELECT id, email FROM users WHERE guest_id = ?').get(guestId);
      if (email) {
        const duplicate = db.prepare('SELECT id FROM users WHERE email = ? AND (guest_id IS NULL OR guest_id != ?)').get(email, guestId);
        if (duplicate) return res.status(409).json({ error: '이미 사용 중인 이메일입니다. 이메일 없이 계속하거나 다른 이메일을 입력해주세요.' });
      }

      let userId;
      if (existingGuest) {
        db.prepare('UPDATE users SET name = ?, email = COALESCE(?, email) WHERE id = ?').run(name, email, existingGuest.id);
        userId = existingGuest.id;
      } else {
        const result = db.prepare('INSERT INTO users (name, email, password, guest_id) VALUES (?, ?, NULL, ?)').run(name, email, guestId);
        userId = result.lastInsertRowid;
      }
      const token = uuidv4();
      db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, userId);
      const user = db.prepare('SELECT id, name, email, guest_id IS NOT NULL AS isGuest FROM users WHERE id = ?').get(userId);
      res.json({ token, guestId, user });
    },

    login(req, res) {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({ error: '이메일과 비밀번호를 입력해주세요.' });
      }

      const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
      if (!user?.password || !bcrypt.compareSync(password, user.password)) {
        return res.status(401).json({ error: '이메일 또는 비밀번호가 올바르지 않습니다.' });
      }

      const token = uuidv4();
      db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, user.id);
      res.json({ token, user: { id: user.id, name: user.name, email: user.email } });
    },

    me(req, res) {
      const token = req.headers.authorization?.replace('Bearer ', '');
      if (!token) return res.status(401).json({ error: '인증이 필요합니다.' });

      const session = db.prepare(`
        SELECT u.id, u.name, u.email, u.guest_id IS NOT NULL AS isGuest FROM sessions s
        JOIN users u ON s.user_id = u.id
        WHERE s.token = ?
      `).get(token);
      if (!session) return res.status(401).json({ error: '유효하지 않은 토큰입니다.' });
      res.json({ user: session });
    },

    logout(req, res) {
      const token = req.headers.authorization?.replace('Bearer ', '');
      if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      res.json({ ok: true });
    },

    updateProfile(req, res) {
      const { name, email } = req.body;
      if (!name && !email) return res.status(400).json({ error: '수정할 정보를 입력해주세요.' });
      if (name && name.trim().length < 2) return res.status(400).json({ error: '이름은 2글자 이상이어야 합니다.' });
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: '올바른 이메일 형식을 입력해주세요.' });
      if (email) {
        const duplicate = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email, req.user.id);
        if (duplicate) return res.status(409).json({ error: '이미 사용 중인 이메일입니다.' });
      }
      if (name) db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name.trim(), req.user.id);
      if (email) db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email.trim(), req.user.id);
      const updated = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(req.user.id);
      res.json({ user: updated });
    },

    updatePassword(req, res) {
      const { currentPassword, newPassword } = req.body;
      if (!currentPassword || !newPassword) {
        return res.status(400).json({ error: '현재 비밀번호와 새 비밀번호를 입력해주세요.' });
      }
      if (newPassword.length < 4) return res.status(400).json({ error: '새 비밀번호는 4자 이상이어야 합니다.' });
      const user = db.prepare('SELECT password FROM users WHERE id = ?').get(req.user.id);
      if (!bcrypt.compareSync(currentPassword, user.password)) {
        return res.status(401).json({ error: '현재 비밀번호가 올바르지 않습니다.' });
      }
      db.prepare('UPDATE users SET password = ? WHERE id = ?').run(bcrypt.hashSync(newPassword, 10), req.user.id);
      res.json({ ok: true });
    },

    createPlace(req, res) {
      const { name, address, lat, lng, icon } = req.body;
      if (!name || lat == null || lng == null) {
        return res.status(400).json({ error: '장소 이름과 위치 정보가 필요합니다.' });
      }
      const count = db.prepare('SELECT COUNT(*) as cnt FROM saved_places WHERE user_id = ?').get(req.user.id);
      if (count && count.cnt >= 20) {
        return res.status(400).json({ error: '즐겨찾기는 최대 20개까지 저장할 수 있습니다.' });
      }
      const result = db.prepare(
        'INSERT INTO saved_places (user_id, name, address, lat, lng, icon) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(req.user.id, name, address || '', lat, lng, icon || 'star');
      res.json({ id: result.lastInsertRowid, name, address, lat, lng, icon: icon || 'star' });
    },

    listPlaces(req, res) {
      const places = db.prepare('SELECT * FROM saved_places WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
      res.json({ places });
    },

    deletePlace(req, res) {
      const place = db.prepare('SELECT id FROM saved_places WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
      if (!place) return res.status(404).json({ error: '장소를 찾을 수 없습니다.' });
      db.prepare('DELETE FROM saved_places WHERE id = ?').run(req.params.id);
      res.json({ ok: true });
    },

    saveRouteHistory(req, res) {
      const { originName, originLat, originLng, destName, destLat, destLng, distance, duration } = req.body;
      if (!destName || destLat == null || destLng == null) {
        return res.status(400).json({ error: '목적지 정보가 필요합니다.' });
      }
      db.prepare(
        'INSERT INTO route_history (user_id, origin_name, origin_lat, origin_lng, dest_name, dest_lat, dest_lng, distance, duration) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(req.user.id, originName || null, originLat || null, originLng || null, destName, destLat, destLng, distance || null, duration || null);
      res.json({ ok: true });
    },

    listRouteHistory(req, res) {
      const routes = db.prepare('SELECT * FROM route_history WHERE user_id = ? ORDER BY id DESC LIMIT 20').all(req.user.id);
      res.json({ routes });
    }
  };
}
