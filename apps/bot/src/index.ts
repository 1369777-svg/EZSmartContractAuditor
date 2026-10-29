// apps/bot/src/index.ts
import { Bot } from "grammy";
import { CONFIG } from "./config.js";
import { getOrCreateUser } from "./db.js";
import http from "node:http";

const bot = new Bot(CONFIG.TELEGRAM_BOT_TOKEN);

bot.command("start", async (ctx) => {
  if (!ctx.from) return;
  const user = await getOrCreateUser(ctx.from.id, ctx.from.username ?? null);
  await ctx.reply(
    `👋 Привет, ${ctx.from.first_name}!\n\n` +
      `Я AI-аудитор смарт-контрактов.\n` +
      `Твой баланс: ${user.credits} кредит(ов)\n\n` +
      `Команды:\n` +
      `/audit — проверить контракт\n` +
      `/balance — баланс кредитов\n` +
      `/buy — купить кредиты`,
  );
});

bot.command("balance", async (ctx) => {
  if (!ctx.from) return;
  const user = await getOrCreateUser(ctx.from.id, ctx.from.username ?? null);
  await ctx.reply(`💳 Баланс: ${user.credits} кредит(ов)`);
});

// --- HTTP-сервер для Render (чтобы не было "No open ports detected") ---
const port = process.env.PORT || 10000;
http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("Bot is running");
}).listen(port, () => {
  console.log(`Health check server listening on port ${port}`);
});

// --- Запуск бота (polling) ---
bot.start();
console.log("Bot @ez_auditor_bot started");