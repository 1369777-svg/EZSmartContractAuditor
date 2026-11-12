import { config } from "./config.js";

export type Chain = "ethereum" | "bsc" | "polygon" | "pulsechain";

export async function runAudit(
  ctx: any, 
  contractAddress: string, 
  chain: Chain, 
  lang: string,
  i18n: any
) {
  const etherscanKey = (config.ETHERSCAN_API_KEY || "").trim();
  if (!etherscanKey) throw new Error("ETHERSCAN_API_KEY не задан в Render");

  let sourceCode = "";
  let contractName = "Unknown";

  // 1. ПОЛУЧАЕМ КОД КОНТРАКТА
  if (chain === "pulsechain") {
    // PulseChain через Blockscout
    const url = `https://api.scan.pulsechain.com/api/v2/smart-contracts/${contractAddress}`;
    const scanRes = await fetch(url);
    if (!scanRes.ok) throw new Error("Не удалось получить код из PulseChain (Blockscout). Проверь адрес.");
    const data = await scanRes.json();
    sourceCode = data.source_code || "";
    contractName = data.name || "Unknown";
  } else {
    // EVM сети через Etherscan V2
    const chainId = chain === "ethereum" ? 1 : chain === "bsc" ? 56 : chain === "polygon" ? 137 : 1;
    const url = `https://api.etherscan.io/v2/api?chainid=${chainId}&module=contract&action=getsourcecode&address=${contractAddress}&apikey=${etherscanKey}`;
    const scanRes = await fetch(url);
    const scanData = await scanRes.json();

    if (scanData.status !== "1" && scanData.status !== 1) {
      throw new Error(`Etherscan ошибка: ${scanData.message}`);
    }
    const contractData = scanData.result[0];
    sourceCode = contractData?.SourceCode || "";
    contractName = contractData?.ContractName || "Unknown";
  }

  if (!sourceCode || sourceCode.trim() === "") {
    throw new Error("Код контракта пуст (возможно, он не верифицирован).");
  }

  await ctx.reply(i18n.t(lang, "code_downloaded", { name: contractName, length: sourceCode.length }));

  // 2. ОТПРАВЛЯЕМ В DEEPSEEK
  const deepseekKey = (config.DEEPSEEK_API_KEY || "").trim();
  if (!deepseekKey) throw new Error("DEEPSEEK_API_KEY не задан");

  const prompt = `
You are a professional smart contract auditor. Analyze the following Solidity code.
Find vulnerabilities (Reentrancy, Overflow, Access Control, etc.).
Return the answer STRICTLY in JSON format without markdown wrappers.
JSON format:
{
  "score": <number from 0 to 100, where 100 is completely safe>,
  "summary": "<brief summary in the SAME LANGUAGE as the user's request (${lang})>",
  "risks": ["<risk 1>", "<risk 2>"]
}
Contract code (${contractName}):
${sourceCode.slice(0, 50000)} 
`;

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
    throw new Error(`DeepSeek ошибка: ${JSON.stringify(aiData)}`);
  }

  const content = aiData.choices[0].message.content;
  const cleanJson = content.replace(/```json/g, "").replace(/```/g, "").trim();
  try {
    const parsed = JSON.parse(cleanJson);
    // Приводим риски к строкам, если пришли объекты
    if (parsed.risks && Array.isArray(parsed.risks)) {
      parsed.risks = parsed.risks.map((r: any) => {
        if (typeof r === "string") return r;
        if (typeof r === "object") return r.description || r.risk || JSON.stringify(r);
        return String(r);
      });
    }
    // Убеждаемся, что summary - строка
    if (typeof parsed.summary !== "string") {
      parsed.summary = JSON.stringify(parsed.summary);
    }
    // Убеждаемся, что score - число
    parsed.score = Number(parsed.score) || 0;
    
    return parsed;
  } catch (err) {
    console.error("JSON Parse error:", cleanJson);
    throw new Error("AI вернул некорректный формат данных.");
  }
}


