# ЧЕКПОИНТ ПРОЕКТА: EZ Smart Contract Auditor

## 1. Общая суть
SaaS-сервис AI-аудита смарт-контрактов. Telegram-бот анализирует уязвимости и выдает PDF-отчеты. 
Стек: Node.js (grammY, Express) -> Render.com (хостинг) -> Supabase (Postgres + REST) -> DeepSeek V3 (LLM) + Etherscan/Blockscout.

## 2. Текущий статус (Работает в продакшене)
- **Бот:** `@ez_auditor_bot` (Long Polling, не Webhook).
- **Хостинг:** Render.com (Web Service + Express для удержания порта).
- **БД:** Supabase (REST API, проект `ez-auditor-backup`).
- **AI:** DeepSeek (ключ в Render Env).
- **Сети:** Ethereum (Etherscan V2), PulseChain (Blockscout API). BSC и Polygon в UI есть, но требуют проверки chainid.
- **Монетизация:** Telegram Stars (100 Stars = 5 кредитов).
- **PDF:** Генерируется через `pdfkit` и отправляется документом.

## 3. КРИТИЧЕСКИЕ ПРАВИЛА РАЗРАБОТКИ (Уроки, которые мы усвоили)
1. **БД только через REST:** Не использовать прямые подключения к Postgres (`postgres.js`). Только `@supabase/supabase-js`. Render блокирует IPv6, а DNS пулеров Supabase часто падает.
2. **Никаких Webhooks на Render Free:** Render "засыпает" или блокирует POST-запросы от Telegram. Используем Long Polling (`bot.start()`), но держим Express-сервер открытым (`app.listen`), иначе Render убьет процесс по таймауту (`No open ports detected`).
3. **Сессии и Стейт:** В grammY нельзя хранить состояние в глобальных переменных (они сбрасываются). Используем `ctx.session` или БД.
4. **Обработка ошибок:** ВСЕГДА оборачивать вызовы `ctx.replyWithInvoice` и внешние API в `try/catch`, иначе бот молча падает.
5. **PowerShell и Set-Content:** При генерации кода через `Set-Content` в PowerShell нужно быть осторожным с символами `$` и обратными кавычками (они ломают шаблонные строки). Лучше использовать одинарные кавычки для `@' ... '@`.
6. **Supabase RLS:** Для service_role нужно явно создавать политику `Allow all`, иначе бот не сможет писать в таблицы.
7. **Telegram 409 Conflict:** При деплое на Render старый и новый процессы могут пересечься. Это нормально, если ошибка исчезает через 1-2 минуты. Если нет — делать `Clear build cache & deploy`.
8. **Etherscan V2:** Старый API V1 отключен. Используем `https://api.etherscan.io/v2/api?chainid=...`.

## 4. Структура файлов (apps/bot/src/)
- `index.ts` — точка входа, Express-сервер, обработчики команд (start, buy, balance, audit).
- `db.ts` — функции Supabase (getCredits, addCredits, createAudit).
- `audit.ts` — скачивание кода (Etherscan/Blockscout) и вызов DeepSeek.
- `i18n.ts` — словари RU/EN/IT и функция `t()`.
- `pdf.ts` — генератор PDF через `pdfkit`.
- `config.ts` — валидация env-переменных.

## 5. Переменные окружения (Render)
- `BOT_TOKEN`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `DEEPSEEK_API_KEY`
- `ETHERSCAN_API_KEY`
- `WEBHOOK_SECRET` (опционально)
- `PORT` (задается Render автоматически)

## 6. Как восстановить проект с нуля
1. Клонировать репозиторий.
2. Запустить `npm install` в `apps/bot`.
3. В Supabase выполнить SQL из `supabase/init.sql`.
4. На Render задеплоить через `render.yaml` (Blueprint).
5. Ввести env-переменные.

## 7. Что осталось сделать (To-Do)
- Добавить BSC и Polygon (проверить chainid и API).
- Автоматический мониторинг новых токенов (краулер).
- Интеграция с кошельками.
