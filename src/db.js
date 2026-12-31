import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(__dirname, '..', 'data', 'bot.db');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);

const DEFAULT_LEGACY_GROUP = '@gameonxbox';

function columnNames(table) {
  return db.pragma(`table_info(${table})`).map((c) => c.name);
}

async function resolveChatId(chatRef) {
  const token = process.env.BOT_TOKEN;
  if (!token) {
    throw new Error('Немає BOT_TOKEN, не можу резолвнути групу для міграції');
  }

  const url = `https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(chatRef)}`;
  const res = await fetch(url);
  const data = await res.json();

  if (!data.ok) {
    throw new Error(
      `Не вдалося знайти чат ${chatRef}: ${data.description || 'unknown error'}`,
    );
  }

  return data.result.id;
}

async function getLegacyChatId() {
  const fromEnv = process.env.LEGACY_CHAT_ID;
  if (fromEnv && /^-?\d+$/.test(fromEnv.trim())) {
    return Number(fromEnv.trim());
  }

  const username = fromEnv?.startsWith('@')
    ? fromEnv
    : process.env.LEGACY_CHAT_USERNAME || DEFAULT_LEGACY_GROUP;

  return resolveChatId(username);
}

async function migrateToChatScope() {
  const userCols = columnNames('users');
  const unluckyCols = columnNames('last_unlucky');
  const needsUsers = userCols.length > 0 && !userCols.includes('chat_id');
  const needsUnlucky = unluckyCols.length > 0 && !unluckyCols.includes('chat_id');

  if (!needsUsers && !needsUnlucky) {
    return;
  }

  const legacyChatId = await getLegacyChatId();
  console.log(`Міграція старої статистики → chat_id=${legacyChatId}`);

  if (needsUsers) {
    db.exec(`
      CREATE TABLE users_v2 (
        chat_id INTEGER NOT NULL,
        telegram_id INTEGER NOT NULL,
        nickname TEXT NOT NULL,
        penis_length INTEGER NOT NULL DEFAULT 0,
        last_played_date TEXT,
        PRIMARY KEY (chat_id, telegram_id)
      );
    `);
    db.prepare(
      `INSERT INTO users_v2 (chat_id, telegram_id, nickname, penis_length, last_played_date)
       SELECT ?, telegram_id, nickname, penis_length, last_played_date FROM users`,
    ).run(legacyChatId);
    db.exec(`
      DROP TABLE users;
      ALTER TABLE users_v2 RENAME TO users;
    `);
    console.log(`Міграція users → ${legacyChatId}`);
  }

  if (needsUnlucky) {
    db.exec(`
      CREATE TABLE last_unlucky_v2 (
        chat_id INTEGER PRIMARY KEY,
        telegram_id INTEGER NOT NULL,
        nickname TEXT NOT NULL
      );
    `);
    db.prepare(
      `INSERT OR REPLACE INTO last_unlucky_v2 (chat_id, telegram_id, nickname)
       SELECT ?, telegram_id, nickname FROM last_unlucky`,
    ).run(legacyChatId);
    db.exec(`
      DROP TABLE last_unlucky;
      ALTER TABLE last_unlucky_v2 RENAME TO last_unlucky;
    `);
    console.log(`Міграція last_unlucky → ${legacyChatId}`);
  }
}

function migrateStripMentionNicknames() {
  const users = db
    .prepare(`UPDATE users SET nickname = substr(nickname, 2) WHERE nickname LIKE '@%'`)
    .run();
  const unlucky = db
    .prepare(
      `UPDATE last_unlucky SET nickname = substr(nickname, 2) WHERE nickname LIKE '@%'`,
    )
    .run();

  if (users.changes || unlucky.changes) {
    console.log(
      `Міграція ніків: users=${users.changes}, last_unlucky=${unlucky.changes}`,
    );
  }
}

export async function initDb() {
  await migrateToChatScope();

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      chat_id INTEGER NOT NULL,
      telegram_id INTEGER NOT NULL,
      nickname TEXT NOT NULL,
      penis_length INTEGER NOT NULL DEFAULT 0,
      last_played_date TEXT,
      PRIMARY KEY (chat_id, telegram_id)
    );

    CREATE TABLE IF NOT EXISTS last_unlucky (
      chat_id INTEGER PRIMARY KEY,
      telegram_id INTEGER NOT NULL,
      nickname TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS year_leaders (
      chat_id INTEGER NOT NULL,
      year INTEGER NOT NULL,
      telegram_id INTEGER NOT NULL,
      nickname TEXT NOT NULL,
      penis_length INTEGER NOT NULL,
      PRIMARY KEY (chat_id, year)
    );

    CREATE TABLE IF NOT EXISTS season_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      year INTEGER NOT NULL
    );
  `);

  migrateStripMentionNicknames();
  ensureSeason();
}

export function getOrCreateUser(chatId, telegramId, nickname) {
  const existing = db
    .prepare('SELECT * FROM users WHERE chat_id = ? AND telegram_id = ?')
    .get(chatId, telegramId);

  if (existing) {
    if (existing.nickname !== nickname) {
      db.prepare(
        'UPDATE users SET nickname = ? WHERE chat_id = ? AND telegram_id = ?',
      ).run(nickname, chatId, telegramId);
      existing.nickname = nickname;
    }
    return existing;
  }

  db.prepare(
    'INSERT INTO users (chat_id, telegram_id, nickname, penis_length, last_played_date) VALUES (?, ?, ?, 0, NULL)',
  ).run(chatId, telegramId, nickname);

  return db
    .prepare('SELECT * FROM users WHERE chat_id = ? AND telegram_id = ?')
    .get(chatId, telegramId);
}

export function playToday(chatId, telegramId, delta) {
  const today = todayDate();
  db.prepare(
    'UPDATE users SET penis_length = penis_length + ?, last_played_date = ? WHERE chat_id = ? AND telegram_id = ?',
  ).run(delta, today, chatId, telegramId);

  return db
    .prepare('SELECT * FROM users WHERE chat_id = ? AND telegram_id = ?')
    .get(chatId, telegramId);
}

export function hasPlayedToday(user) {
  return user.last_played_date === todayDate();
}

export function getLastUnlucky(chatId) {
  return (
    db
      .prepare(
        'SELECT telegram_id, nickname FROM last_unlucky WHERE chat_id = ?',
      )
      .get(chatId) ?? null
  );
}

export function setLastUnlucky(chatId, telegramId, nickname) {
  db.prepare(
    `INSERT INTO last_unlucky (chat_id, telegram_id, nickname) VALUES (?, ?, ?)
     ON CONFLICT(chat_id) DO UPDATE SET
       telegram_id = excluded.telegram_id,
       nickname = excluded.nickname`,
  ).run(chatId, telegramId, nickname);
}

export function getLeaderboard(chatId, limit = 10) {
  return db
    .prepare(
      `SELECT nickname, penis_length FROM users
       WHERE chat_id = ? AND last_played_date IS NOT NULL
       ORDER BY penis_length DESC, nickname ASC LIMIT ?`,
    )
    .all(chatId, limit);
}

export function getAllPlayers(chatId) {
  return db
    .prepare(
      `SELECT nickname, penis_length FROM users
       WHERE chat_id = ? AND last_played_date IS NOT NULL
       ORDER BY penis_length DESC, nickname ASC`,
    )
    .all(chatId);
}

export function getYearLeaders(chatId) {
  return db
    .prepare(
      `SELECT year, nickname, penis_length FROM year_leaders
       WHERE chat_id = ?
       ORDER BY year ASC`,
    )
    .all(chatId);
}

/** Close finished years: save the chat leader, then reset current scores. */
export function ensureSeason(now = new Date()) {
  const year = now.getFullYear();
  const state = db.prepare('SELECT year FROM season_state WHERE id = 1').get();

  if (!state) {
    db.prepare('INSERT INTO season_state (id, year) VALUES (1, ?)').run(year);
    return { rolled: false, year };
  }

  if (state.year >= year) {
    return { rolled: false, year };
  }

  const closedYear = state.year;
  const closeSeason = db.transaction(() => {
    const chats = db.prepare('SELECT DISTINCT chat_id FROM users').all();
    const saveLeader = db.prepare(
      `INSERT OR IGNORE INTO year_leaders (chat_id, year, telegram_id, nickname, penis_length)
       VALUES (?, ?, ?, ?, ?)`,
    );
    const topPlayer = db.prepare(
      `SELECT telegram_id, nickname, penis_length FROM users
       WHERE chat_id = ? AND (last_played_date IS NOT NULL OR penis_length != 0)
       ORDER BY penis_length DESC, nickname ASC
       LIMIT 1`,
    );

    for (const { chat_id: chatId } of chats) {
      const leader = topPlayer.get(chatId);
      if (!leader) continue;
      saveLeader.run(
        chatId,
        closedYear,
        leader.telegram_id,
        leader.nickname,
        leader.penis_length,
      );
    }

    db.prepare('UPDATE users SET penis_length = 0, last_played_date = NULL').run();
    db.prepare('DELETE FROM last_unlucky').run();
    db.prepare('UPDATE season_state SET year = ? WHERE id = 1').run(year);
  });

  closeSeason();
  console.log(`Сезон ${closedYear} закрито, лідерів збережено. Новий рік: ${year}`);
  return { rolled: true, closedYear, year };
}

function todayDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
