// apps/bot/src/index.ts
import { Bot, webhookCallback } from "grammy";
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

// --- HTTP-сервер для Render + Webhook ---
const port = process.env.PORT || 10000;

// webhookCallback создает middleware для обработки POST-запросов от Telegram
const handleUpdate = webhookCallback(bot, "std/http");

const server = http.createServer(async (req, res) => {
  // Telegram отправляет POST на секретный путь (токен бота)
  if (req.method === "POST" && req.url === `/${bot.token}`) {
    try {
      await handleUpdate(req, res);
    } catch (err) {
      console.error("Webhook error:", err);
      res.writeHead(500);
      res.end("Error");
    }
    return;
  }

  // Health check для Render
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("Bot is running (webhook mode)");
});

server.listen(port, async () => {
  console.log(`Server listening on port ${port}`);

  // Устанавливаем вебхук в Telegram
  // URL должен быть публичным (Render его дает)
  const webhookUrl = `https://ez-audit-bot.onrender.com/${bot.token}`;
  try {
    await bot.api.setWebhook(webhookUrl);
    console.log(`Webhook set to: ${webhookUrl}`);
  } catch (err) {
    console.error("Failed to set webhook:", err);
  }
});