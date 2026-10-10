// supabase/functions/_shared/audit/cost-guard.ts
// Защита от перерасхода на LLM: считаем $ по usage и режем при превышении.

import { ENV } from "../env.ts";

type Usage = { input_tokens: number; output_tokens: number };

const PRICES = {
  "gemini-2.0-flash": { in: 0.10, out: 0.40 },
  "deepseek-chat": { in: 0.27, out: 1.10 },
  "gpt-4o-mini": { in: 0.15, out: 0.60 },
} as const;

export type ModelKey = keyof typeof PRICES;

export function usdCost(model: ModelKey, u: Usage): number {
  const p = PRICES[model];
  return (u.input_tokens * p.in + u.output_tokens * p.out) / 1_000_000;
}

export function assertUnderBudget(
  model: ModelKey,
  u: Usage,
  spentSoFar: number,
): number {
  const cost = usdCost(model, u);
  if (spentSoFar + cost > ENV.MAX_AUDIT_COST_USD) {
    throw new Error(
      `cost_guard_exceeded: total=$${(spentSoFar + cost).toFixed(4)}`,
    );
  }
  return cost;
}
