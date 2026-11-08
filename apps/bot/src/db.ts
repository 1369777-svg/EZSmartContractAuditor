import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { config } from "./config.js";

export const supabase: SupabaseClient = createClient(
  config.SUPABASE_URL,
  config.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: { persistSession: false, autoRefreshToken: false },
  }
);

export interface UserRow {
  telegram_id: number;
  username?: string | null;
  credits: number;
  created_at?: string;
}

export async function getOrCreateUser(
  telegramId: number,
  username?: string
): Promise<UserRow> {
  const { data: existing, error: selectErr } = await supabase
    .from("users")
    .select("*")
    .eq("telegram_id", telegramId)
    .maybeSingle();

  if (selectErr) throw selectErr;
  if (existing) return existing as UserRow;

  const { data: created, error: insertErr } = await supabase
    .from("users")
    .insert({ telegram_id: telegramId, username: username ?? null, credits: 0 })
    .select("*")
    .single();

  if (insertErr) throw insertErr;
  return created as UserRow;
}

export async function getCredits(telegramId: number): Promise<number> {
  const { data, error } = await supabase
    .from("users")
    .select("credits")
    .eq("telegram_id", telegramId)
    .maybeSingle();
  if (error) throw error;
  return data?.credits ?? 0;
}

export async function addCredits(
  telegramId: number,
  amount: number
): Promise<number> {
  const current = await getCredits(telegramId);
  const next = current + amount;
  const { error } = await supabase
    .from("users")
    .update({ credits: next })
    .eq("telegram_id", telegramId);
  if (error) throw error;
  return next;
}

export async function decrementCredits(
  telegramId: number,
  amount = 1
): Promise<number> {
  const current = await getCredits(telegramId);
  if (current < amount) throw new Error("NOT_ENOUGH_CREDITS");
  const next = current - amount;
  const { error } = await supabase
    .from("users")
    .update({ credits: next })
    .eq("telegram_id", telegramId);
  if (error) throw error;
  return next;
}

export async function createAudit(params: {
  telegram_id: number;
  contract_address: string;
  chain: string;
  status?: string;
  report?: any;
  cost_usd?: number;
}): Promise<{ id: string }> {
  const { data, error } = await supabase
    .from("audits")
    .insert({
      telegram_id: params.telegram_id,
      contract_address: params.contract_address,
      chain: params.chain,
      status: params.status ?? "pending",
      report: params.report ?? null,
      cost_usd: params.cost_usd ?? 0,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data as { id: string };
}

export async function updateUserLang(telegramId: number, lang: string): Promise<void> {
  const { error } = await supabase
    .from("users")
    .update({ language: lang })
    .eq("telegram_id", telegramId);
  if (error) throw error;
}

export async function getUserLang(telegramId: number): Promise<string> {
  const { data, error } = await supabase
    .from("users")
    .select("language")
    .eq("telegram_id", telegramId)
    .maybeSingle();
  if (error) throw error;
  return data?.language || "ru";
}

export async function updateUserChain(telegramId: number, chain: string): Promise<void> {
  const { error } = await supabase
    .from("users")
    .update({ chain })
    .eq("telegram_id", telegramId);
  if (error) throw error;
}

export async function getUserChain(telegramId: number): Promise<string> {
  const { data, error } = await supabase
    .from("users")
    .select("chain")
    .eq("telegram_id", telegramId)
    .maybeSingle();
  if (error) throw error;
  return data?.chain || "ethereum";
}
