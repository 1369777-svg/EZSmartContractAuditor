import "dotenv/config";
import express from "express";
import { Bot, Context, webhookCallback, InlineKeyboard } from "grammy";
import { session, SessionFlavor } from "grammy";
import { config } from "./config.js";
import { 
  getOrCreateUser, 
  getCredits, 
  addCredits, 
  decrementCredits, 
  supabase,
  createAudit,
  updateUserLang,
  getUserLang
} from "./db.js";
import { t, Lang } from "./i18n.js";
import { runAudit, Chain } from "./audit.js";

// Тип для сессии
interface SessionData {
  chain: Chain;
}
type MyContext = Context & SessionFlavor<SessionData>;

const bot = new Bot<MyContext>(config.BOT_TOKEN);

// Подключаем сессии (хранятся в памяти)
bot.use(session({ initial: (): SessionData => ({ chain: "ethereum" }) }));

// --- ВЫБОР ЯЗЫКА ---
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
  if (from) await updateUserLang(from.id, lang);
  
  const kb = new InlineKeyboard()
    .text(t(lang, "chain_eth"), "chain_ethereum")
    .text(t(lang, "chain_bsc"), "chain_bsc").row()
    .text(t(lang, "chain_poly"), "chain_polygon")
    .text(t(lang, "chain_pulse"), "chain_pulsechain");

  await ctx.editMessageText(t(lang, "start"), { reply_markup: kb });
  await ctx.answerCallbackQuery(t(lang, "lang_set"));
});

// --- ВЫБОР СЕТИ ---
bot.callbackQuery(/chain_(ethereum|bsc|polygon|pulsechain)/, async (ctx) => {
  const chain = ctx.match[1] as Chain;
  const from = ctx.from;
  if (!from) return;
  const lang = (await getUserLang(from.id)) as Lang;

  // Сохраняем в сессию!
  ctx.session.chain = chain;

  await ctx.editMessageText(`${t(lang, "ask_address")}\n\nСеть / Network: ${chain.toUpperCase()}`);
  await ctx.answerCallbackQuery();
});

// --- БАЛАНС ---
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

// --- АУДИТ (ловим текст) ---
bot.on("message:text", async (ctx) => {
  const text = ctx.message.text.trim();
  const from = ctx.from;

  if (!text.startsWith("0x") || text.length !== 42) return;
  if (!from) return;

  const lang = (await getUserLang(from.id)) as Lang;
  
  // Берем сеть из сессии!
  const chain = ctx.session.chain || "ethereum";

  try {
    const credits = await getCredits(from.id);
    if (credits < 1) {
      await ctx.reply(t(lang, "no_credits"));
      return;
    }

    await ctx.reply(t(lang, "downloading", { chain: chain.toUpperCase() }));
    await decrementCredits(from.id, 1);

    const data = await runAudit(ctx, text, chain, lang, { t });

    await createAudit({
      telegram_id: from.id,
      contract_address: text,
      chain: chain,
      status: "completed",
      report: data,
      cost_usd: 0.005,
    });

    const risksText = data?.risks ? data.risks.map((r: string) => `- ${r}`).join("\n") : "None / Нет";

    await ctx.reply(t(lang, "audit_done", {
      chain: chain.toUpperCase(),
      address: text,
      score: data?.score ?? "N/A",
      summary: data?.summary ?? "No data",
      risks: risksText
    }));

  } catch (e: any) {
    console.error("Audit error:", e);
    await addCredits(from.id, 1);
    await ctx.reply(t(lang, "error", { error: e.message }));
  }
});


// --- ПОКУПКА КРЕДИТОВ (Telegram Stars) ---
bot.command("buy", async (ctx) => {
  await ctx.reply("Тестовая команда /buy работает!");
  return; // временно отключаем счет
  try {
    await ctx.replyWithInvoice(
      "5 кредитов для аудита",
      "Пополнение баланса на 5 кредитов для EZ Smart Contract Auditor.",
      "buy_5_credits",
      "XTR",
      [{ label: "5 кредитов", amount: 100 }]
    );
  } catch (e: any) {
    console.error("BUY ERROR:", e);
    await ctx.reply(`⚠️ Ошибка при создании счета: ${e.message}`);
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
bot.catch((err) => console.error("Bot error:", err.error));

// --- СЕРВЕР ---
const app = express();
app.use((req, res, next) => { console.log(`[HTTP] ${req.method} ${req.path}`); next(); });
app.use(express.json());

app.get("/", (_req, res) => res.send("EZ Auditor bot is running"));
app.get("/health", async (_req, res) => {
  try {
    const { error } = await supabase.from("users").select("telegram_id", { count: "exact", head: true }).limit(1);
    if (error) throw error;
    res.json({ ok: true, db: "up" });
  } catch (e: any) {
    res.status(500).json({ ok: false, db: "down", error: e?.message });
  }
});

app.use(`/webhook/${config.BOT_TOKEN}`, webhookCallback(bot, "express", {
  secretToken: config.WEBHOOK_SECRET || undefined,
}));

app.listen(config.PORT, async () => {
  console.log(`Server listening on port ${config.PORT}`);
  if (!config.RENDER_EXTERNAL_URL) return;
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








