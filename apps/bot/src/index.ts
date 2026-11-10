import "dotenv/config";
import express from "express";
import { Bot, InlineKeyboard, InputFile } from "grammy";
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
import { generateAuditPdf } from "./pdf.js";

const bot = new Bot(config.BOT_TOKEN);

bot.use(async (ctx, next) => {
  console.log(`[UPDATE] from ${ctx.from?.id}: ${ctx.message?.text || "no text"}`);
  await next();
});

// --- КОМАНДЫ ---
bot.command("help", async (ctx) => {
  const helpText = `
🤖 **EZ Smart Contract Auditor**

Я анализирую смарт-контракты с помощью AI (DeepSeek) и нахожу уязвимости.

**Как пользоваться:**
1. Нажми /start, чтобы выбрать язык и сеть.
2. Отправь адрес контракта (начиная с 0x).
3. Подожди 20–30 секунд, пока я скачаю код и проверю его.

**Стоимость:** 1 кредит за аудит.
**Пополнить баланс:** /buy (Telegram Stars).
**Проверить баланс:** /balance.

*Поддерживаемые сети:* Ethereum, BSC, Polygon, PulseChain.
*Языки:* Русский, English, Italiano.

По вопросам работы: @твой_ник_поддержки
  `;
  await ctx.reply(helpText, { parse_mode: "Markdown" });
});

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

// --- ПОКУПКА (Telegram Stars) ---
bot.command("buy", async (ctx) => {
  console.log("BUY COMMAND TRIGGERED!");
  try {
    await ctx.replyWithInvoice(
      "5 кредитов",
      "Пополнение баланса на 5 кредитов.",
      "buy_5",
      "XTR",
      [{ label: "5 кредитов", amount: 100 }]
    );
    console.log("INVOICE SENT SUCCESSFULLY!");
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

// --- АУДИТ ---
bot.on("message:text", async (ctx) => {
  const text = ctx.message.text.trim();
  const from = ctx.from;

  if (!text.startsWith("0x") || text.length !== 42) return;
  if (!from) return;

  const lang = (await getUserLang(from.id)) as Lang;
  const chain: Chain = "ethereum"; 

  try {
    const credits = await getCredits(from.id);
    if (credits < 1) {
      await ctx.reply(t(lang, "no_credits"));
      return;
    }

    await ctx.reply(`⏳ Принял адрес. Скачиваю код и запускаю AI-аудит (займет 20–30 сек)...`);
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

    const risksText = data?.risks ? data.risks.map((r: string) => `- ${r}`).join("\n") : "Рисков не обнаружено.";

    const pdfBuffer = await generateAuditPdf(data, text, chain);
await ctx.replyWithDocument(new InputFile(pdfBuffer, `Audit_${text.slice(0, 8)}.pdf`));

await ctx.reply(t(lang, "audit_done", {
      chain: chain.toUpperCase(),
      address: text,
      score: data?.score ?? "N/A",
      summary: data?.summary ?? "Нет данных",
      risks: risksText
    }));

  } catch (e: any) {
    console.error("Audit error:", e);
    await addCredits(from.id, 1);
    await ctx.reply(`❌ Ошибка при аудите: ${e.message}. Кредит возвращен.`);
  }
});


// Умная подсказка, если пользователь пишет что-то не то
bot.on("message:text", async (ctx) => {
  const text = ctx.message.text.trim();
  // Если это не команда и не адрес контракта (проверка на 0x...)
  if (!text.startsWith("/") && !text.startsWith("0x")) {
    await ctx.reply("Похоже, ты отправил не адрес контракта. 🤔\n\nПожалуйста, отправь адрес, начинающийся с `0x` (42 символа), или используй /help для инструкции.");
  }
});

bot.catch((err) => console.error("Bot error:", err.error));

// --- СЕРВЕР ---
const app = express();
app.use(express.json());

app.get("/", (req, res) => res.send("Bot is running"));
app.get("/health", (req, res) => res.json({ ok: true, db: "up" }));

app.listen(Number(process.env.PORT) || 10000, () => {
  console.log("Express server listening on port", process.env.PORT || 10000);
});

await bot.api.setMyCommands([
  { command: "start", description: "Начать / Start" },
  { command: "help", description: "Помощь / Help" },
  { command: "buy", description: "Купить кредиты / Buy credits" },
  { command: "balance", description: "Баланс / Balance" }
]);
console.log("Commands menu set.");
console.log("Starting bot in Long Polling mode...");
bot.start({
  onStart: (botInfo) => {
    console.log(`Bot @${botInfo.username} started!`);
  }
});


