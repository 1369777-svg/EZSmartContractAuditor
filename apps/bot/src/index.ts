import express from "express";
import { Bot, webhookCallback } from "grammy";
import { CONFIG } from "./config.js";
import { getOrCreateUser } from "./db.js";

const bot = new Bot(CONFIG.TELEGRAM_BOT_TOKEN);

bot.catch((err) => {
  const ctx = err.ctx;
  console.error(`Error while handling update ${ctx.update.update_id}:`);
  const e = err.error;
  if (e instanceof Error) {
    console.error(e.message);
    console.error(e.stack);
  } else {
    console.error(e);
  }
});

bot.command("start", async (ctx) => {
  if (!ctx.from) return;
  try {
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
  } catch (err) {
    // УЛУЧШЕННОЕ ЛОГИРОВАНИЕ:
    console.error("=== DB ERROR IN /start ===");
    console.error("Full error object:", JSON.stringify(err, Object.getOwnPropertyNames(err), 2));
    if (err instanceof Error) {
      console.error("Message:", err.message);
      console.error("Stack:", err.stack);
      // Если ошибка fetch, смотрим cause
      if (err.cause) console.error("Cause:", err.cause);
    }
    await ctx.reply("⚠️ Ошибка подключения к базе данных. Попробуйте позже.");
  }
});

bot.command("balance", async (ctx) => {
  if (!ctx.from) return;
  try {
    const user = await getOrCreateUser(ctx.from.id, ctx.from.username ?? null);
    await ctx.reply(`💳 Баланс: ${user.credits} кредит(ов)`);
  } catch (err) {
    console.error("=== DB ERROR IN /balance ===");
    console.error(err);
    await ctx.reply("⚠️ Ошибка подключения к базе данных.");
  }
});

const app = express();
app.use(express.json());
app.use(`/${bot.token}`, webhookCallback(bot, "express"));

app.get("/", (_req, res) => {
  res.status(200).send("Bot is running (webhook mode)");
});

const port = process.env.PORT || 10000;
app.listen(port, async () => {
  console.log(`Server listening on port ${port}`);
  const webhookUrl = `https://ez-audit-bot.onrender.com/${bot.token}`;
  try {
    await bot.api.setWebhook(webhookUrl);
    console.log(`Webhook set to: ${webhookUrl}`);
  } catch (err) {
    console.error("Failed to set webhook:", err);
  }
});
