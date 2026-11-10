import "dotenv/config";
import express from "express";
import { Bot, InlineKeyboard } from "grammy";
import { config } from "./config.js";
import { 
  getOrCreateUser, 
  getCredits,
  decrementCredits, 
  addCredits, 
  supabase,
  updateUserLang,
  getUserLang
} from "./db.js";
import { t, Lang } from "./i18n.js";

const bot = new Bot(config.BOT_TOKEN);

// Логирование входящих сообщений
bot.use(async (ctx, next) => {
  console.log(`[UPDATE] from ${ctx.from?.id}: ${ctx.message?.text || "no text"}`);
  await next();
});

// --- КОМАНДЫ ---
bot.command("start", async (ctx) => {
  const from = ctx.from;
  if (!from) return;
  try {
    await getOrCreateUser(from.id, from.username);
  } catch (e) {
    console.error("DB error on /start:", e);
  }

  const kb = new InlineKeyboard()
    .text("🇷🇺 Русский", "lang_ru")
    .text("🇬🇧 English", "lang_en")
    .row()
    .text("🇮🇹 Italiano", "lang_it");

  await ctx.reply("Выбери язык / Choose language / Scegli la lingua:", { reply_markup: kb });
});

bot.callbackQuery(/lang_(ru|en|it)/, async (ctx) => {
  const lang = ctx.match[1] as Lang;
  const from = ctx.from;
  if (from) await updateUserLang(from.id, lang).catch(console.error);
  
  const kb = new InlineKeyboard()
    .text(t(lang, "chain_eth"), "chain_ethereum")
    .text(t(lang, "chain_bsc"), "chain_bsc").row()
    .text(t(lang, "chain_poly"), "chain_polygon")
    .text(t(lang, "chain_pulse"), "chain_pulsechain");

  await ctx.reply(t(lang, "start"), { reply_markup: kb });
  await ctx.answerCallbackQuery(t(lang, "lang_set"));
});


bot.callbackQuery(/chain_(ethereum|bsc|polygon|pulsechain)/, async (ctx) => {
  const chain = ctx.match[1] as string;
  const from = ctx.from;
  if (!from) return;
  const lang = (await getUserLang(from.id)) as Lang;

  await ctx.reply(`Сеть выбрана: ${chain.toUpperCase()}\n\nОтправь мне адрес смарт-контракта (начиная с 0x), и я запущу аудит.\n\nСтоимость: 1 кредит.`);
  await ctx.answerCallbackQuery();
});

bot.on("message:text", async (ctx) => {
  const text = ctx.message.text.trim();
  const from = ctx.from;

  if (!text.startsWith("0x") || text.length !== 42) return;
  if (!from) return;

  const lang = (await getUserLang(from.id)) as Lang;

  try {
    const credits = await getCredits(from.id);
    if (credits < 1) {
      await ctx.reply(t(lang, "no_credits"));
      return;
    }

    await ctx.reply(`⏳ Принял адрес. Запускаю аудит...`);
    await decrementCredits(from.id, 1);
    
    // Заглушка вместо реального аудита (чтобы проверить работу)
    await ctx.reply("✅ Аудит запущен (тестовый режим).");
  } catch (e: any) {
    console.error("Audit error:", e);
    await addCredits(from.id, 1);
    await ctx.reply(`❌ Ошибка: ${e.message}`);
  }
});
bot.command("buy", async (ctx) => {
  try {
    await ctx.replyWithInvoice(
      "5 кредитов",
      "Пополнение баланса на 5 кредитов.",
      "buy_5",
      "XTR",
      [{ label: "5 кредитов", amount: 100 }]
    );
  } catch (e: any) {
    console.error("BUY ERROR:", e.message);
    await ctx.reply(`⚠️ Ошибка: ${e.message}`);
  }
});

bot.on("pre_checkout_query", async (ctx) => {
  await ctx.answerPreCheckoutQuery(true);
});

bot.on("message:successful_payment", async (ctx) => {
  const from = ctx.from;
  if (!from) return;
  const payment = ctx.message.successful_payment;

  await addCredits(from.id, 5);

  await supabase.from("payments").insert({
    telegram_id: from.id,
    amount: payment.total_amount,
    currency: payment.currency,
    status: "completed",
    telegram_payment_charge_id: payment.telegram_payment_charge_id,
    provider_payment_charge_id: payment.provider_payment_charge_id,
    invoice_payload: payment.invoice_payload,
  });

  await ctx.reply(`✅ Оплата прошла успешно! Начислено 5 кредитов. Твой баланс: ${await getCredits(from.id)}`);
});

bot.command("balance", async (ctx) => {
  const from = ctx.from;
  if (!from) return;
  const lang = (await getUserLang(from.id)) as Lang;
  try {
    const credits = await getCredits(from.id);
    await ctx.reply(t(lang, "balance", { credits }));
  } catch (e) {
    await ctx.reply("Error / Ошибка");
  }
});

bot.catch((err) => console.error("Bot error:", err.error));

// --- СЕРВЕР (чтобы Render видел порт) ---
const app = express();
app.use(express.json());

app.get("/", (req, res) => res.send("Bot is running"));
app.get("/health", (req, res) => res.json({ ok: true, db: "up" }));

app.listen(Number(process.env.PORT) || 10000, () => {
  console.log("Express server listening on port", process.env.PORT || 10000);
});

// --- БОТ (Long Polling) ---
console.log("Starting bot in Long Polling mode...");
bot.start({
  onStart: (botInfo) => {
    console.log(`Bot @${botInfo.username} started!`);
  }
});



