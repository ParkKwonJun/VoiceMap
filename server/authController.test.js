import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import initSqlJs from 'sql.js';
import { v4 as uuidv4 } from 'uuid';
import { createAuthController } from './controllers/authController.js';
import Database from './db/index.js';
import { initializeSchema } from './db/schema.js';

async function createDatabase(t, legacy = false) {
  const directory = mkdtempSync(path.join(tmpdir(), 'voicemap-auth-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const SQL = await initSqlJs();
  const sqlDb = new SQL.Database();
  const db = new Database(sqlDb, path.join(directory, 'test.db'));
  if (legacy) {
    db.exec('PRAGMA foreign_keys = ON');
    db.exec(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now'))
      );
      INSERT INTO users (name, email, password) VALUES ('이전 사용자', 'old@example.com', 'legacy-hash');
      CREATE TABLE sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id)
      );
      INSERT INTO sessions (token, user_id) VALUES ('old-token', 1);
    `);
  }
  initializeSchema(db);
  return db;
}

function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test('passwordless guest sessions create no password value and cannot use password login', async (t) => {
  const db = await createDatabase(t);
  const controller = createAuthController({ db });
  const result = response();
  const guestId = uuidv4();
  controller.guest({ body: { name: '보행 사용자', email: 'walk@example.com', guestId } }, result);

  assert.equal(result.statusCode, 200);
  assert.equal(result.body.user.isGuest, 1);
  assert.equal(db.prepare('SELECT password FROM users WHERE id = ?').get(result.body.user.id).password, null);

  const loginResult = response();
  controller.login({ body: { email: 'walk@example.com', password: 'anything' } }, loginResult);
  assert.equal(loginResult.statusCode, 401);

  const resumed = response();
  controller.guest({ body: { name: '보행 사용자', guestId } }, resumed);
  assert.equal(resumed.body.user.id, result.body.user.id);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM users WHERE guest_id = ?').get(guestId).count, 1);
});

test('existing user records survive the passwordless schema migration', async (t) => {
  const db = await createDatabase(t, true);
  const user = db.prepare('SELECT name, email, password, guest_id FROM users WHERE id = 1').get();
  const session = db.prepare('SELECT user_id FROM sessions WHERE token = ?').get('old-token');
  const columns = db.prepare('PRAGMA table_info(users)').all();

  assert.deepEqual(user, {
    name: '이전 사용자',
    email: 'old@example.com',
    password: 'legacy-hash',
    guest_id: null,
  });
  assert.equal(session.user_id, 1);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  assert.equal(columns.find((column) => column.name === 'email').notnull, 0);
  assert.equal(columns.find((column) => column.name === 'password').notnull, 0);
});
