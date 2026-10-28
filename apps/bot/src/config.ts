import { config } from "dotenv";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Ищем .env в корне проекта (поднимаемся на 3 уровня выше src/config.ts)
config({ path: resolve(__dirname, "../../../.env") });

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env: ${name}`);
  return v;
}

export const CONFIG = {
  TELEGRAM_BOT_TOKEN: required("TELEGRAM_BOT_TOKEN"),
  SUPABASE_URL: required("SUPABASE_URL"),
  SUPABASE_SERVICE_ROLE_KEY: required("SUPABASE_SERVICE_ROLE_KEY"),
  STARS_PRICE_STARTER: 100,
  STARS_PRICE_PRO: 400,
  CREDITS_STARTER: 5,
  CREDITS_PRO: 25,
  FREE_AUDIT_MAX_LINES: 500,
  PAID_AUDIT_MAX_LINES: 1500,
  DAILY_AUDIT_LIMIT: 3,
} as const;
