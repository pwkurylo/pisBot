import 'dotenv/config';
import { Telegraf } from 'telegraf';
import {
  getOrCreateUser,
  hasPlayedToday,
  playToday,
  getLeaderboard,
} from './db.js';

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error('Немає BOT_TOKEN у .env');
  process.exit(1);
}

const bot = new Telegraf(token);

function displayName(ctx) {
  const from = ctx.from;
  return from.username
    ? `@${from.username}`
    : [from.first_name, from.last_name].filter(Boolean).join(' ') || `id${from.id}`;
}

function randomDelta() {
  // від -5 до +10 включно
  return Math.floor(Math.random() * 16) - 5;
}

function formatCm(n) {
  return `${n} см`;
}

async function handlePlay(ctx) {
  const user = getOrCreateUser(ctx.from.id, displayName(ctx));

  if (hasPlayedToday(user)) {
    await ctx.reply(
      `${user.nickname}, ти вже подрюнькав сьогодні 🔥\n` +
        `Зараз: ${formatCm(user.penis_length)}\n` +
        `Спробуй знову після 00:00`,
    );
    return;
  }

  const delta = randomDelta();
  const updated = playToday(user.telegram_id, delta);
  const sign = delta > 0 ? '+' : '';

  let mood;
  if (delta >= 7) mood = 'вау, ріст пішов 🚀';
  else if (delta > 0) mood = 'трохи підріс 🙂';
  else if (delta === 0) mood = 'нуль — ні туди ні сюди 😐';
  else if (delta >= -3) mood = 'трохи стислось 😬';
  else mood = 'ой… похолодало 🥶';

  await ctx.reply(
    `🔥 ${updated.nickname} подрюнькав малого!\n` +
      `Сьогодні: ${sign}${delta} см — ${mood}\n` +
      `Загалом: ${formatCm(updated.penis_length)}`,
  );
}

async function handleLeaderboard(ctx) {
  const top = getLeaderboard(10);

  if (top.length === 0) {
    await ctx.reply(
      'Поки нікого немає. Напиши «подрюнькати малого», щоб стати першим 👀',
    );
    return;
  }

  const lines = top.map((u, i) => {
    const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`;
    return `${medal} ${u.nickname} — ${formatCm(u.penis_length)}`;
  });

  await ctx.reply(`🍆 Найбільший член:\n\n${lines.join('\n')}`);
}

bot.start(async (ctx) => {
  await ctx.reply(
    'Привіт! Це пісюнковий бот 🍆\n\n' +
      'Команди:\n' +
      '• подрюнькати малого / /podryunkaty — раз на день (−5…+10 см)\n' +
      '• найбільший член / /leaderboard / /top_piska — топ гравців\n\n' +
      'О 00:00 можна грати знову.',
  );
});

bot.command('podryunkaty', handlePlay);
bot.command('leaderboard', handleLeaderboard);
bot.command('top', handleLeaderboard);
bot.command('top_piska', handleLeaderboard);

bot.hears(/^подрюнькати\s+малого$/i, handlePlay);
bot.hears(/^найбільший\s+член$/i, handleLeaderboard);

bot.launch().then(() => {
  console.log('Пісюнковий бот запущено 🍆');
});

process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
