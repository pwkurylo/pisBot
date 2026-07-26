import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(__dirname, '..', 'data', 'bot.db');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    telegram_id INTEGER PRIMARY KEY,
    nickname TEXT NOT NULL,
    penis_length INTEGER NOT NULL DEFAULT 0,
    last_played_date TEXT
  )
`);

export function getOrCreateUser(telegramId, nickname) {
  const existing = db
    .prepare('SELECT * FROM users WHERE telegram_id = ?')
    .get(telegramId);

  if (existing) {
    if (existing.nickname !== nickname) {
      db.prepare('UPDATE users SET nickname = ? WHERE telegram_id = ?').run(
        nickname,
        telegramId,
      );
      existing.nickname = nickname;
    }
    return existing;
  }

  db.prepare(
    'INSERT INTO users (telegram_id, nickname, penis_length, last_played_date) VALUES (?, ?, 0, NULL)',
  ).run(telegramId, nickname);

  return db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(telegramId);
}

export function playToday(telegramId, delta) {
  const today = todayDate();
  db.prepare(
    'UPDATE users SET penis_length = penis_length + ?, last_played_date = ? WHERE telegram_id = ?',
  ).run(delta, today, telegramId);

  return db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(telegramId);
}

export function hasPlayedToday(user) {
  return user.last_played_date === todayDate();
}

export function getLeaderboard(limit = 10) {
  return db
    .prepare(
      'SELECT nickname, penis_length FROM users ORDER BY penis_length DESC, nickname ASC LIMIT ?',
    )
    .all(limit);
}

function todayDate() {
  // Локальна дата сервера (YYYY-MM-DD) — оновлення о 00:00
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
