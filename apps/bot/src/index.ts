import "dotenv/config";
import express from "express";
import { Bot, webhookCallback } from "grammy";
import { config } from "./config.js";
import { getOrCreateUser, getCredits, supabase } from "./db.js";

const bot = new Bot(config.BOT_TOKEN);

bot.command("start", async (ctx) => {
  const from = ctx.from;
  if (!from) return;
  try {
    await getOrCreateUser(from.id, from.username);
  } catch (e) {
    console.error("DB error on /start:", e);
  }
  await ctx.reply(
    "Привет! Я EZ Smart Contract Auditor.\n\n" +
      "Команды:\n" +
      "/audit — проверить контракт\n" +
      "/balance — посмотреть баланс кредитов"
  );
});

bot.command("balance", async (ctx) => {
  const from = ctx.from;
  if (!from) return;
  try {
    const credits = await getCredits(from.id);
    await ctx.reply(`Баланс: ${credits} кредитов.`);
  } catch (e) {
    console.error("DB error on /balance:", e);
    await ctx.reply("Не удалось получить баланс. Попробуй позже.");
  }
});

bot.command("audit", async (ctx) => {
  await ctx.reply(
    "Аудит скоро появится. Пока проверь /balance — БД уже подключена."
  );
});

bot.catch((err) => {
  console.error("Bot error:", err.error);
});

const app = express();
app.use(express.json());

app.get("/", (_req, res) => {
  res.send("EZ Auditor bot is running");
});

app.get("/health", async (_req, res) => {
  try {
    const { error } = await supabase
      .from("users")
      .select("telegram_id", { count: "exact", head: true })
      .limit(1);
    if (error) throw error;
    res.json({ ok: true, db: "up" });
  } catch (e: any) {
    res.status(500).json({ ok: false, db: "down", error: e?.message ?? String(e) });
  }
});

app.use(
  `/webhook/${config.BOT_TOKEN}`,
  webhookCallback(bot, "express", {
    secretToken: config.WEBHOOK_SECRET || undefined,
  })
);

app.listen(config.PORT, async () => {
  console.log(`Server listening on port ${config.PORT}`);
  if (!config.RENDER_EXTERNAL_URL) {
    console.warn("RENDER_EXTERNAL_URL not set — webhook not registered");
    return;
  }
  const webhookUrl = `${config.RENDER_EXTERNAL_URL}/webhook/${config.BOT_TOKEN}`;
  try {
    await bot.api.setWebhook(webhookUrl, {
      secret_token: config.WEBHOOK_SECRET || undefined,
      drop_pending_updates: true,
    });
    console.log(`Webhook set to: ${webhookUrl}`);
  } catch (e) {
    console.error("Failed to set webhook:", e);
  }
});
