// supabase/functions/_shared/env.ts
// Единая точка чтения секретов. Никогда не хардкодим ключи.

function required(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Missing env: ${name}`);
  return v;
}

export const ENV = {
  SUPABASE_URL: required("SUPABASE_URL"),
  SUPABASE_SERVICE_ROLE_KEY: required("SUPABASE_SERVICE_ROLE_KEY"),
  ETHERSCAN_API_KEY: required("ETHERSCAN_API_KEY"),
  GEMINI_API_KEY: required("GEMINI_API_KEY"),
  DEEPSEEK_API_KEY: required("DEEPSEEK_API_KEY"),
  OPENAI_API_KEY: required("OPENAI_API_KEY"),
  MAX_AUDIT_COST_USD: Number(Deno.env.get("MAX_AUDIT_COST_USD") ?? "0.15"),
} as const;
