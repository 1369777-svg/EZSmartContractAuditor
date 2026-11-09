import "dotenv/config";
import { Bot, InlineKeyboard } from "grammy";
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

const bot = new Bot(config.BOT_TOKEN);

// Логируем все входящие сообщения
bot.use(async (ctx, next) => {
  console.log(`[UPDATE] from ${ctx.from?.id}: ${ctx.message?.text || "no text"}`);
  await next();
});

// --- КОМАНДЫ ---
bot.command("start", async (ctx) => {
  const from = ctx.from;
  if (!from) return;
  await getOrCreateUser(from.id, from.username).catch(console.error);

  const kb = new InlineKeyboard()
    .text("🇷🇺 Русский", "lang_ru")
    .text("🇬🇧 English", "lang_en")
    .row()
    .text("🇮🇹 Italiano", "lang_it");

  await ctx.reply("Выбери язык / Choose language / Scegli la lingua:", { reply_markup: kb });
});

bot.callbackQuery(/lang_(ru|en|it)/, async (ctx) => {
  const lang = ctx.match[1] as Lang;
  await updateUserLang(ctx.from.id, lang).catch(console.error);
  
  const kb = new InlineKeyboard()
    .text(t(lang, "chain_eth"), "chain_ethereum")
    .text(t(lang, "chain_bsc"), "chain_bsc").row()
    .text(t(lang, "chain_poly"), "chain_polygon")
    .text(t(lang, "chain_pulse"), "chain_pulsechain");

  await ctx.editMessageText(t(lang, "start"), { reply_markup: kb });
  await ctx.answerCallbackQuery(t(lang, "lang_set"));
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

bot.command("balance", async (ctx) => {
  if (!ctx.from) return;
  const lang = (await getUserLang(ctx.from.id)) as Lang;
  const credits = await getCredits(ctx.from.id);
  await ctx.reply(t(lang, "balance", { credits }));
});

// --- ЗАПУСК БЕЗ EXPRESS (Long Polling) ---
console.log("Starting bot in Long Polling mode...");
bot.start({
  onStart: (botInfo) => {
    console.log(`Bot @${botInfo.username} started!`);
  }
});

