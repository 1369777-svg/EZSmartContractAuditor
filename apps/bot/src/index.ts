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


// --- ФУНКЦИЯ АУДИТА ---
async function runAudit(contractAddress: string, chain: string = "ethereum") {
  // 1. Получаем исходный код через Etherscan API (для Ethereum)
  // Если контракт в другой сети, логику нужно будет расширить
  const etherscanKey = config.ETHERSCAN_API_KEY;
  if (!etherscanKey) throw new Error("ETHERSCAN_API_KEY не задан");

  const url = `https://api.etherscan.io/api?module=contract&action=getsourcecode&address=${contractAddress}&apikey=${etherscanKey}`;
  const scanRes = await fetch(url);
  const scanData = await scanRes.json();

  if (scanData.status !== "1" || !scanData.result[0].SourceCode) {
    throw new Error("Не удалось получить исходный код контракта (возможно, он не верифицирован).");
  }
  
  const sourceCode = scanData.result[0].SourceCode;
  const contractName = scanData.result[0].ContractName;

  // 2. Отправляем код в DeepSeek
  const deepseekKey = config.DEEPSEEK_API_KEY;
  if (!deepseekKey) throw new Error("DEEPSEEK_API_KEY не задан");

  const prompt = `
Ты — профессиональный аудитор смарт-контрактов. Проанализируй следующий код на Solidity.
Найди уязвимости (Reentrancy, Overflow, Access Control и т.д.). 
Верни ответ СТРОГО в формате JSON без markdown-оберток, чтобы я мог его распарсить.
Формат JSON:
{
  "score": <число от 0 до 100, где 100 - абсолютно безопасно>,
  "summary": "<краткое резюме на русском языке, 1-2 предложения>",
  "risks": ["<риск 1>", "<риск 2>"]
}

Код контракта (${contractName}):
${sourceCode.slice(0, 50000)} 
`; // Ограничиваем до 50k символов, чтобы не превысить лимиты контекста

  const aiRes = await fetch("https://api.deepseek.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${deepseekKey}`
    },
    body: JSON.stringify({
      model: "deepseek-chat",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.2
    })
  });

  const aiData = await aiRes.json();
  if (!aiData.choices || !aiData.choices[0]) {
    throw new Error("Ошибка от DeepSeek API: " + JSON.stringify(aiData));
  }

  const content = aiData.choices[0].message.content;
  
  // Очищаем от возможных markdown-оберток (```json ... ```)
  const cleanJson = content.replace(/```json/g, "").replace(/```/g, "").trim();
  
  return JSON.parse(cleanJson);
}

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

  if (!text.startsWith("0x") || text.length !== 42) {
    return;
  }

  if (!from) return;

  try {
    const credits = await getCredits(from.id);
    if (credits < 1) {
      await ctx.reply("❌ У тебя закончились кредиты. Пополни баланс командой /buy.");
      return;
    }

    await ctx.reply("⏳ Принял адрес. Скачиваю код и запускаю AI-аудит (займет 20–30 секунд)...");

    await decrementCredits(from.id, 1);

    const data = await runAudit(text, "ethereum");

    await createAudit({
      telegram_id: from.id,
      contract_address: text,
      chain: "ethereum",
      status: "completed",
      report: data,
      cost_usd: 0.005,
    });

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
