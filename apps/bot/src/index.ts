import "dotenv/config";
import express from "express";
import { Bot, webhookCallback } from "grammy";
import { config } from "./config.js";
import { 
  getOrCreateUser, 
  getCredits, 
  addCredits, 
  decrementCredits, 
  supabase,
  createAudit
} from "./db.js";

const bot = new Bot(config.BOT_TOKEN);

// --- КОМАНДЫ ---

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
      "/audit — проверить контракт (стоит 1 кредит)\n" +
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
    "Отправь мне адрес смарт-контракта (начиная с 0x), и я запущу аудит.\n\n" +
    "Стоимость: 1 кредит."
  );
});

// --- ОБРАБОТКА АДРЕСА КОНТРАКТА ---

bot.on("message:text", async (ctx) => {
  const text = ctx.message.text.trim();
  const from = ctx.from;

  // Проверяем, что это адрес контракта (0x + 40 символов)
  if (!text.startsWith("0x") || text.length !== 42) {
    return; // Игнорируем обычный текст
  }

  if (!from) return;

  try {
    const credits = await getCredits(from.id);
    if (credits < 1) {
      await ctx.reply("❌ У тебя закончились кредиты. Пополни баланс командой /buy.");
      return;
    }

    await ctx.reply("⏳ Принял адрес. Запускаю AI-аудит (займет 20–30 секунд)...");

    // Списываем кредит авансом
    await decrementCredits(from.id, 1);

    // Вызываем Edge Function в Supabase
    const { data, error } = await supabase.functions.invoke("analyze-contract", {
      body: { contractAddress: text, chain: "ethereum" },
    });

    if (error) throw error;

    // Сохраняем в БД
    await createAudit({
      telegram_id: from.id,
      contract_address: text,
      chain: "ethereum",
      status: "completed",
      report: data,
      cost_usd: 0.005,
    });

    // Формируем ответ (адаптируем под структуру твоего JSON)
    const reportText = `
✅ **Аудит завершен!**
Контракт: \`${text}\`

**Оценка безопасности:** ${data?.score ?? "N/A"}/100

**Краткое резюме:**
${data?.summary ?? "Нет данных"}

**Найденные риски:**
${data?.risks ? data.risks.map((r: string) => `- ${r}`).join("\n") : "Рисков не обнаружено."}
    `;

    await ctx.reply(reportText, { parse_mode: "Markdown" });

  } catch (e: any) {
    console.error("Audit error:", e);
    // Возвращаем кредит, если упало
    await addCredits(from.id, 1);
    await ctx.reply(`❌ Ошибка при аудите: ${e.message}. Кредит возвращен.`);
  }
});

bot.catch((err) => {
  console.error("Bot error:", err.error);
});

// --- СЕРВЕР ---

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
