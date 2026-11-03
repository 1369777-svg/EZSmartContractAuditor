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
