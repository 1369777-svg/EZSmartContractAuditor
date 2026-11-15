# ЧЕКПОИНТ ПРОЕКТА: EZ Smart Contract Auditor

## 1. Общая суть
SaaS-сервис AI-аудита смарт-контрактов. Telegram-бот анализирует уязвимости и выдает PDF-отчеты. 
Стек: Node.js (grammY, Express) -> Render.com (хостинг) -> Supabase (Postgres + REST) -> DeepSeek V3 (LLM) + Etherscan/Blockscout.

## 2. Текущий статус (Работает в продакшене)
- **Бот:** `@ez_auditor_bot` (Long Polling + Express для порта).
- **Хостинг:** Render.com (Web Service).
- **БД:** Supabase (REST API).
- **AI:** DeepSeek (ключ в Render Env).
- **Сети:** Ethereum (Etherscan V2), PulseChain (Blockscout API). BSC и Polygon скрыты до покупки платного ключа Etherscan.
- **Монетизация:** Telegram Stars (100 Stars = 5 кредитов).
- **PDF:** Темная тема, неоновый бирюзовый акцент, шрифт Roboto (Base64). Генерация через `pdfkit`.

## 3. КРИТИЧЕСКИЕ ПРАВИЛА РАЗРАБОТКИ
1. **БД только через REST:** Не использовать прямые подключения к Postgres. Только `@supabase/supabase-js`.
2. **Никаких Webhooks на Render Free:** Используем Long Polling (`bot.start()`), но держим Express-сервер открытым (`app.listen`), иначе Render убьет процесс.
3. **Ошибка 409 Conflict:** При деплое Render запускает 2 процесса. Это нормально, если ошибка исчезает через 1-2 минуты.
4. **Supabase RLS:** Для service_role нужно явно создавать политику `Allow all`.
5. **Etherscan V2:** Старый API V1 отключен. Используем `https://api.etherscan.io/v2/api?chainid=...`.
6. **PDF-шрифты:** Использовать только `.ttf` (Base64). `.woff` и `.woff2` не поддерживаются `pdfkit`.
7. **PowerShell:** При использовании `Set-Content` быть осторожным с символами `$` и `@` (ломают строки).

## 4. Что осталось сделать (To-Do)
- Добавить логотип в шапку PDF (файл `assets/logo.png` есть, но нужно проверить путь на Render).
- Запустить маркетинг (SEO, каналы, чаты PulseChain).
- Настроить UptimeRobot (не дать Render и Supabase уснуть).
