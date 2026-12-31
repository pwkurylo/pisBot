import 'dotenv/config';
import { Telegraf } from 'telegraf';
import {
  initDb,
  ensureSeason,
  getOrCreateUser,
  hasPlayedToday,
  playToday,
  getLastUnlucky,
  setLastUnlucky,
  getLeaderboard,
  getAllPlayers,
  getYearLeaders,
} from './db.js';
import { fillPlayMessage } from './playMessages.js';

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error('Немає BOT_TOKEN у .env');
  process.exit(1);
}

await initDb();

const bot = new Telegraf(token);

function displayName(ctx) {
  const from = ctx.from;
  return from.username
    ? from.username
    : [from.first_name, from.last_name].filter(Boolean).join(' ') || `id${from.id}`;
}

function withoutMention(name) {
  return String(name || '').replace(/^@/, '');
}

function randomDelta() {
  // від -5 до +10 включно
  return Math.floor(Math.random() * 16) - 5;
}

function formatCm(n) {
  return `${n} см`;
}

function chatId(ctx) {
  return ctx.chat?.id;
}

async function handlePlay(ctx) {
  ensureSeason();
  const scope = chatId(ctx);
  const user = getOrCreateUser(scope, ctx.from.id, displayName(ctx));

  if (hasPlayedToday(user)) {
    await ctx.reply(
      `${withoutMention(user.nickname)}, ти вже подрюнькав сьогодні 🔥\n` +
        `Зараз: ${formatCm(user.penis_length)}\n` +
        `Спробуй знову після 00:00`,
    );
    return;
  }

  const delta = randomDelta();
  const lastUnlucky = getLastUnlucky(scope);
  const updated = playToday(scope, user.telegram_id, delta);

  const mentionUnlucky =
    delta >= 1 &&
    delta <= 5 &&
    lastUnlucky &&
    lastUnlucky.telegram_id !== user.telegram_id
      ? withoutMention(lastUnlucky.nickname)
      : null;

  await ctx.reply(
    fillPlayMessage(delta, {
      nickname: withoutMention(updated.nickname),
      total: formatCm(updated.penis_length),
      lastUnlucky: mentionUnlucky,
    }),
  );

  if (delta < 0) {
    setLastUnlucky(scope, user.telegram_id, withoutMention(updated.nickname));
  }
}

function formatYearLeaders(chatId) {
  const leaders = getYearLeaders(chatId);
  if (leaders.length === 0) {
    return '';
  }

  const lines = leaders.map((leader) => {
    const name = withoutMention(leader.nickname);
    return (
      `${leader.year} - в цьому році найбільшим хуєм був ${name} ` +
      `з довжиною ${formatCm(leader.penis_length)}`
    );
  });

  return `\n\n🏆 Лідери років:\n${lines.join('\n')}`;
}

async function handleLeaderboard(ctx) {
  ensureSeason();
  const scope = chatId(ctx);
  const top = getLeaderboard(scope, 10);
  const yearLeaders = formatYearLeaders(scope);

  if (top.length === 0) {
    await ctx.reply(
      'Поки нікого немає. Напиши «подрюнькати малого», щоб стати першим 👀' +
        yearLeaders,
    );
    return;
  }

  const winner = withoutMention(top[0].nickname);
  const lines = top.map((u, i) => {
    const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`;
    return `${medal} ${withoutMention(u.nickname)} — ${formatCm(u.penis_length)}`;
  });

  await ctx.reply(
    `В номінації «Найбільший хуй спільноти» сьогодні перемагає ${winner}\n\n` +
      `🍆 Найбільший член:\n\n${lines.join('\n')}` +
      yearLeaders,
  );
}

async function handleAllPlayers(ctx) {
  ensureSeason();
  const players = getAllPlayers(chatId(ctx));

  if (players.length === 0) {
    await ctx.reply(
      'Поки нікого немає. Напиши «подрюнькати малого», щоб стати першим 👀',
    );
    return;
  }

  const lines = players.map((u, i) => {
    return `${i + 1}. ${withoutMention(u.nickname)} — ${formatCm(u.penis_length)}`;
  });

  const header = `🍆 Усі гравці (${players.length}):\n`;
  const chunks = [];
  let chunk = header;

  for (const line of lines) {
    const next = `${chunk}\n${line}`;
    if (next.length > 4000) {
      chunks.push(chunk);
      chunk = line;
    } else {
      chunk = next;
    }
  }
  chunks.push(chunk);

  for (const text of chunks) {
    await ctx.reply(text);
  }
}

bot.start(async (ctx) => {
  await ctx.reply(
    'Привіт! Це пісюнковий бот 🍆\n\n' +
      'Команди:\n' +
      '• подрюнькати малого / /podryunkaty — раз на день (−5…+10 см)\n' +
      '• найбільший член / /leaderboard / /top_piska — топ гравців і лідери років\n' +
      '• всі гравці / /players / /all_piska — повний список\n\n' +
      'О 00:00 можна грати знову. 1 січня рахунок обнуляється, лідер року лишається.',
  );
});

bot.command('podryunkaty', handlePlay);
bot.command('leaderboard', handleLeaderboard);
bot.command('top', handleLeaderboard);
bot.command('top_piska', handleLeaderboard);
bot.command('players', handleAllPlayers);
bot.command('all_piska', handleAllPlayers);

bot.hears(/^подрюнькати\s+малого$/i, handlePlay);
bot.hears(/^найбільший\s+член$/i, handleLeaderboard);
bot.hears(/^всі\s+гравці$/i, handleAllPlayers);

const BOT_COMMANDS = [
  { command: 'start', description: 'привіт і правила' },
  { command: 'podryunkaty', description: 'подрюнькати малого' },
  { command: 'top_piska', description: 'топ гравців' },
  { command: 'players', description: 'усі гравці' },
];

async function registerBotCommands() {
  const scopes = [
    { type: 'default' },
    { type: 'all_private_chats' },
    { type: 'all_group_chats' },
  ];

  for (const scope of scopes) {
    await bot.telegram.setMyCommands(BOT_COMMANDS, { scope });
  }
}

function msUntilNextMidnight(now = new Date()) {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next.getTime() - now.getTime();
}

function scheduleMidnightSeasonCheck() {
  const delay = msUntilNextMidnight();
  setTimeout(() => {
    try {
      ensureSeason();
    } catch (err) {
      console.error('Не вдалося перевірити сезон:', err);
    }
    scheduleMidnightSeasonCheck();
  }, delay);
}

bot.launch().then(async () => {
  await registerBotCommands();
  ensureSeason();
  scheduleMidnightSeasonCheck();
  console.log('Пісюнковий бот запущено 🍆');
});

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
