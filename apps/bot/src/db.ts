// apps/bot/src/db.ts
import { createClient } from "@supabase/supabase-js";
import { CONFIG } from "./config.js";

export const sb = createClient(
  CONFIG.SUPABASE_URL,
  CONFIG.SUPABASE_SERVICE_ROLE_KEY,
);

export type User = {
  id: string;
  telegram_id: number;
  username: string | null;
  credits: number;
  plan: "free" | "starter" | "pro";
  daily_count: number;
  daily_reset_at: string;
};

export async function getOrCreateUser(
  telegramId: number,
  username: string | null,
): Promise<User> {
  const { data: existing } = await sb
    .from("users")
    .select("*")
    .eq("telegram_id", telegramId)
    .single();

  if (existing) return existing as User;

  const { data: created, error } = await sb
    .from("users")
    .insert({ telegram_id: telegramId, username, credits: 1 })
    .select()
    .single();

  if (error) throw new Error(`db_create_user: ${error.message}`);
  return created as User;
}

export async function consumeCredit(userId: string): Promise<void> {
  const { error } = await sb.rpc("consume_credit", { p_user_id: userId });
  if (error) throw new Error(`consume_credit: ${error.message}`);
}

export async function refundCredit(userId: string, amount: number): Promise<void> {
  const { error } = await sb.rpc("refund_credit", {
    p_user_id: userId,
    p_amount: amount,
  });
  if (error) throw new Error(`refund_credit: ${error.message}`);
}

export async function addCredits(
  userId: string,
  amount: number,
  plan?: "starter" | "pro",
): Promise<void> {
  const { error } = await sb.rpc("add_credits", {
    p_user_id: userId,
    p_amount: amount,
    p_plan: plan ?? null,
  });
  if (error) throw new Error(`add_credits: ${error.message}`);
}

export async function recordPayment(params: {
  userId: string;
  provider: "stars" | "cryptobot" | "usdc_base";
  externalId: string;
  amount: number;
  currency: string;
  creditsAdded: number;
}): Promise<void> {
  const { error } = await sb.from("payments").insert({
    user_id: params.userId,
    provider: params.provider,
    external_id: params.externalId,
    amount: params.amount,
    currency: params.currency,
    credits_added: params.creditsAdded,
    status: "paid",
  });
  if (error) throw new Error(`record_payment: ${error.message}`);
}
