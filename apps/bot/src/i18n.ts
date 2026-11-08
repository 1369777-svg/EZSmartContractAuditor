export type Lang = "ru" | "en" | "it";

const translations = {
  ru: {
    welcome: "Привет! Я EZ Smart Contract Auditor.\n\nВыбери язык / Choose language / Scegli la lingua:\n/ru - Русский\n/en - English\n/it - Italiano",
    lang_set: "🇷🇺 Язык установлен: Русский",
    start: "Привет! Я EZ Smart Contract Auditor.\n\nВыбери сеть для аудита:",
    balance: "Баланс: {credits} кредитов.",
    no_credits: "❌ У тебя закончились кредиты. Пополни баланс командой /buy.",
    ask_address: "Отправь мне адрес смарт-контракта (начиная с 0x), и я запущу аудит.\n\nСтоимость: 1 кредит.",
    downloading: "⏳ Принял адрес. Скачиваю код из сети {chain}...",
    code_downloaded: "✅ Код скачан ({name}, {length} символов). Отправляю в DeepSeek...",
    audit_done: "✅ *Аудит завершен!*\nСеть: {chain}\nКонтракт: `{address}`\n\n*Оценка безопасности:* {score}/100\n\n*Краткое резюме:*\n{summary}\n\n*Найденные риски:*\n{risks}",
    error: "❌ Ошибка при аудите: {error}. Кредит возвращен.",
    choose_chain: "Выбери сеть:",
    chain_eth: "Ethereum",
    chain_bsc: "BSC",
    chain_poly: "Polygon",
    chain_pulse: "PulseChain",
  },
  en: {
    welcome: "Hi! I am EZ Smart Contract Auditor.\n\nChoose language:\n/ru - Русский\n/en - English\n/it - Italiano",
    lang_set: "🇬🇧 Language set: English",
    start: "Hi! I am EZ Smart Contract Auditor.\n\nChoose a network for the audit:",
    balance: "Balance: {credits} credits.",
    no_credits: "❌ You have run out of credits. Top up with /buy.",
    ask_address: "Send me the smart contract address (starting with 0x), and I will start the audit.\n\nCost: 1 credit.",
    downloading: "⏳ Address received. Downloading code from {chain}...",
    code_downloaded: "✅ Code downloaded ({name}, {length} chars). Sending to DeepSeek...",
    audit_done: "✅ *Audit completed!*\nNetwork: {chain}\nContract: `{address}`\n\n*Security score:* {score}/100\n\n*Summary:*\n{summary}\n\n*Risks found:*\n{risks}",
    error: "❌ Audit error: {error}. Credit refunded.",
    choose_chain: "Choose network:",
    chain_eth: "Ethereum",
    chain_bsc: "BSC",
    chain_poly: "Polygon",
    chain_pulse: "PulseChain",
  },
  it: {
    welcome: "Ciao! Sono EZ Smart Contract Auditor.\n\nScegli la lingua:\n/ru - Русский\n/en - English\n/it - Italiano",
    lang_set: "🇮🇹 Lingua impostata: Italiano",
    start: "Ciao! Sono EZ Smart Contract Auditor.\n\nScegli una rete per l'audit:",
    balance: "Saldo: {credits} crediti.",
    no_credits: "❌ Hai esaurito i crediti. Ricarica con /buy.",
    ask_address: "Inviami l'indirizzo dello smart contract (inizia con 0x) e avvierò l'audit.\n\nCosto: 1 credito.",
    downloading: "⏳ Indirizzo ricevuto. Scarico il codice da {chain}...",
    code_downloaded: "✅ Codice scaricato ({name}, {length} caratteri). Invio a DeepSeek...",
    audit_done: "✅ *Audit completato!*\nRete: {chain}\nContratto: `{address}`\n\n*Punteggio di sicurezza:* {score}/100\n\n*Riepilogo:*\n{summary}\n\n*Rischi trovati:*\n{risks}",
    error: "❌ Errore durante l'audit: {error}. Credito rimborsato.",
    choose_chain: "Scegli la rete:",
    chain_eth: "Ethereum",
    chain_bsc: "BSC",
    chain_poly: "Polygon",
    chain_pulse: "PulseChain",
  }
};

export function t(lang: Lang, key: keyof typeof translations["en"], vars?: Record<string, string | number>): string {
  let text = translations[lang]?.[key] || translations["en"][key];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replace(new RegExp(`{${k}}`, "g"), String(v));
    }
  }
  return text;
}
