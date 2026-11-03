import "dotenv/config";

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env: ${name}`);
  return v;
}

export const config = {
  BOT_TOKEN: req("BOT_TOKEN"),
  SUPABASE_URL: req("SUPABASE_URL"),
  SUPABASE_SERVICE_ROLE_KEY: req("SUPABASE_SERVICE_ROLE_KEY"),
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ?? "",
  PORT: Number(process.env.PORT ?? 8080),
  RENDER_EXTERNAL_URL: process.env.RENDER_EXTERNAL_URL ?? "",
  WEBHOOK_SECRET: process.env.WEBHOOK_SECRET ?? "",
  DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY ?? "",
  ETHERSCAN_API_KEY: process.env.ETHERSCAN_API_KEY ?? "",
  BLOCKSCOUT_API_KEY: process.env.BLOCKSCOUT_API_KEY ?? "",
};
