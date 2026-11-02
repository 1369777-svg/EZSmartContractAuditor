import "dotenv/config";
import express from "express";
import { Bot, webhookCallback } from "grammy";

const BOT_TOKEN = process.env.BOT_TOKEN;
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;
const PORT = Number(process.env.PORT ?? 10000);
const BASE_URL = process.env.RENDER_EXTERNAL_URL ?? "https://ez-audit-bot.onrender.com";
const WEBHOOK_PATH = "/webhook";

if (!BOT_TOKEN) throw new Error("BOT_TOKEN is not set");
if (!WEBHOOK_SECRET) throw new Error("WEBHOOK_SECRET is not set");

const bot = new Bot(BOT_TOKEN);

bot.command("start", async (ctx) => {
  await ctx.reply(
    "Привет! Я EZ Smart Contract Auditor.\n\n" +
      "Отправь /audit чтобы проверить контракт, /balance чтобы посмотреть баланс."
  );
});

bot.command("balance", async (ctx) => {
  await ctx.reply("Баланс: 0 кредитов (биллинг в разработке).");
});

bot.catch((err) => {
  console.error("Bot error:", err.error);
});

const app = express();
app.use(express.json());
app.use(WEBHOOK_PATH, webhookCallback(bot, "express"));

app.get("/", (_req, res) => {
  res.send("EZ Auditor bot is running");
});

app.listen(PORT, async () => {
  console.log(`Server listening on port ${PORT}`);
  const webhookUrl = `${BASE_URL}${WEBHOOK_PATH}`;
  try {
    await bot.api.setWebhook(webhookUrl, {
      secret_token: WEBHOOK_SECRET,
      drop_pending_updates: true,
    });
    console.log(`Webhook set to: ${webhookUrl}`);
  } catch (e) {
    console.error("Failed to set webhook:", e);
  }
});