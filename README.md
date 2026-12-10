EZ Smart Contract Auditor
AI-powered security triage for PulseChain and Ethereum smart contracts.

EZ Smart Contract Auditor is a Telegram bot that scans smart contracts for common vulnerabilities, logic risks, and access control issues. It generates a clean, dark-themed PDF report in under a minute.

It is designed as a pre-launch sanity check or a security smoke test—not a replacement for a full manual audit, but a fast, cheap way to catch obvious red flags before you deploy or pay for a professional audit.

🚀 Features
Instant Triage: Send a contract address, get a PDF report in ~60 seconds.

AI-Powered Analysis: Uses DeepSeek V3 for intelligent code review (beyond simple regex).

Multi-Chain Support:

PulseChain (via Blockscout API)

Ethereum (via Etherscan V2 API)

Clean PDF Reports: Dark theme, neon accents, ready to share with your team.

Telegram Native: Built on grammY, paid via Telegram Stars.

Non-Custodial: Your keys, your funds. We just scan the code.

🎯 Who is this for?
PulseChain Builders: Deploying new tokens, vaults, or staking contracts.

Small Dev Teams: Who need a quick baseline before a manual audit.

Meme Coin Creators: Who want to check for obvious honeypots or tax traps before launch.

🛠 How it works
Open the bot: @ez_auditor_bot

Send a contract address (Ethereum or PulseChain).

The bot pulls the source code via Etherscan/Blockscout.

DeepSeek V3 analyzes the code against common vulnerability patterns.

You receive a PDF report with a Security Score and Risk Findings.

Pricing: 100 Telegram Stars = 5 credits. (First scan is often free for early projects).

🧱 Tech Stack
Runtime: Node.js (TypeScript)

Bot Framework: grammY

AI Engine: DeepSeek V3 (via API)

Database: Supabase (PostgreSQL + REST)

PDF Generation: PDFKit (custom dark theme + Roboto font)

Hosting: Render (Web Service + UptimeRobot for keep-alive)

💻 Local Development
Prerequisites
Node.js (v18+)

Supabase account

DeepSeek API Key

Etherscan API Key

Setup
Clone the repository:

bash
git clone https://github.com/1369777-svg/EZSmartContractAuditor.git
cd EZSmartContractAuditor/apps/bot
Install dependencies:

bash
npm install
Create a .env file in the apps/bot directory:

env
BOT_TOKEN=your_telegram_bot_token
SUPABASE_URL=your_supabase_url
SUPABASE_KEY=your_supabase_service_role_key
DEEPSEEK_API_KEY=your_deepseek_key
ETHERSCAN_API_KEY=your_etherscan_key
Run the bot in development mode:

bash
npm run dev
Building for Production
bash
npm run build
npm start
🛡 Security & Disclaimer
This tool is an AI-powered triage assistant, not a certified audit.

It does not guarantee the absence of vulnerabilities.

It is not a substitute for a manual audit by firms like Trail of Bits or OpenZeppelin.

Always review the generated report with a human developer before deploying high-value contracts.

🤝 Contributing
Found a bug? Want to add support for a new chain (BSC, Base, Arbitrum)?
Open an Issue or submit a Pull Request.

📄 License
MIT License. See LICENSE for details.
