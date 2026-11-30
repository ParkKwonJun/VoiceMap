export function createAuthUser(db) {
  return function authUser(req, res, next) {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ error: '인증이 필요합니다.' });

    const session = db.prepare(
      'SELECT u.id, u.name, u.email FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.token = ?'
    ).get(token);
    if (!session) return res.status(401).json({ error: '유효하지 않은 토큰입니다.' });

    req.user = session;
    next();
  };
}
