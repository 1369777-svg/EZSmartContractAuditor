// apps/bot/src/index.ts
import express from "express";
import { Bot, webhookCallback } from "grammy";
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

const app = express();

// Express должен парсить JSON-тело запроса от Telegram
app.use(express.json());

// Webhook на секретном пути (токен бота)
app.use(`/${bot.token}`, webhookCallback(bot, "express"));

// Health check для Render
app.get("/", (_req, res) => {
  res.status(200).send("Bot is running (webhook mode)");
});

const port = process.env.PORT || 10000;
app.listen(port, async () => {
  console.log(`Server listening on port ${port}`);

  // Устанавливаем вебхук в Telegram
  const webhookUrl = `https://ez-audit-bot.onrender.com/${bot.token}`;
  try {
    await bot.api.setWebhook(webhookUrl);
    console.log(`Webhook set to: ${webhookUrl}`);
  } catch (err) {
    console.error("Failed to set webhook:", err);
  }
});