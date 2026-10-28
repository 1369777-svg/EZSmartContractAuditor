// apps/bot/src/index.ts
import dns from "node:dns";
dns.setDefaultResultOrder("ipv4first");
import { Bot } from "grammy";
import { CONFIG } from "./config.js";
import { getOrCreateUser } from "./db.js";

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

bot.start();
