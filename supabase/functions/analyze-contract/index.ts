// supabase/functions/analyze-contract/index.ts
// Главный пайплайн: fetch -> detect -> verify -> merge -> report
// На любой ошибке — рефанд кредита и статус failed.

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { keccak256, toHex } from "https://esm.sh/viem@2";
import { z } from "https://esm.sh/zod@3";

import { ENV } from "../_shared/env.ts";
import { PROMPTS } from "../_shared/prompts.ts";
import { fetchSource } from "../_shared/audit/fetch-source.ts";
import { runGeminiDetector } from "../_shared/llm/gemini.ts";
import { runDeepSeekVerifier } from "../_shared/llm/deepseek.ts";
import { runGpt4oReport } from "../_shared/llm/openai.ts";
import { mergeFindings } from "../_shared/audit/merge.ts";
import { assertUnderBudget } from "../_shared/audit/cost-guard.ts";

const Body = z.object({ audit_id: z.string().uuid() });

const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), {
    status: s,
    headers: { "content-type": "application/json" },
  });

// Упрощённый JSON-снапшот Zod-схемы для промпта (без внешней зависимости)
function auditReportSchemaSnapshot() {
  return {
    type: "object",
    required: [
      "meta",
      "executive_summary",
      "findings",
      "gas_optimizations",
      "limitations",
      "disclaimer",
    ],
    properties: {
      meta: { type: "object" },
      executive_summary: { type: "object" },
      findings: { type: "array" },
      gas_optimizations: { type: "array" },
      positive_notes: { type: "array" },
      limitations: { type: "array" },
      disclaimer: { type: "string" },
    },
  };
}

serve(async (req) => {
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return json({ error: "bad_request" }, 400);
  const { audit_id } = parsed.data;

  const sb = createClient(ENV.SUPABASE_URL, ENV.SUPABASE_SERVICE_ROLE_KEY);

  const { data: audit } = await sb
    .from("audits")
    .select("*")
    .eq("id", audit_id)
    .single();

  if (!audit) return json({ error: "not_found" }, 404);
  if (audit.status !== "pending") return json({ error: "already_processed" }, 409);

  let spent = 0;

  try {
    // 1. Получаем исходник
    await sb.from("audits").update({ status: "fetching" }).eq("id", audit_id);
    const src = await fetchSource(audit.chain, audit.address);
    if (src.lines > 1500) throw new Error("too_large");

    const hash = keccak256(toHex(src.code));
    await sb
      .from("audits")
      .update({
        source_hash: hash,
        source_lines: src.lines,
        status: "analyzing",
      })
      .eq("id", audit_id);

    // 2. Pass 1 — Gemini детектор
    const pass1 = await runGeminiDetector(src.code, PROMPTS.DETECTOR);
    spent += assertUnderBudget("gemini-2.0-flash", pass1.cost, spent);

    // 3. Pass 2 — DeepSeek верификатор
    const pass2 = await runDeepSeekVerifier(
      src.code,
      pass1.out,
      PROMPTS.VERIFIER,
    );
    spent += assertUnderBudget("deepseek-chat", pass2.cost, spent);

    // 4. Детерминированный мерж
    const merged = mergeFindings(
      pass1.out.candidate_findings,
      pass2.out.reviewed,
    );

    // 5. Pass 3 — GPT-4o-mini финальный отчёт (с Zod-retry внутри)
    const { report, cost: pass3cost } = await runGpt4oReport(
      {
        meta: {
          audit_id,
          chain: audit.chain,
          address: audit.address,
          source_hash: hash,
          source_lines: src.lines,
          compiler: src.compiler,
          generated_at: new Date().toISOString(),
          model_stack: ["gemini-2.0-flash", "deepseek-chat", "gpt-4o-mini"],
        },
        findings: merged,
        positives: [],
        schemaJson: JSON.stringify(auditReportSchemaSnapshot(), null, 2),
      },
      PROMPTS.REPORTER,
    );
    spent += assertUnderBudget("gpt-4o-mini", pass3cost, spent);

    // 6. Финал
    await sb
      .from("audits")
      .update({
        status: "done",
        report_json: report,
        finished_at: new Date().toISOString(),
      })
      .eq("id", audit_id);

    return json({ ok: true, cost_usd: Number(spent.toFixed(4)) });
  } catch (e) {
    // Рефанд кредита при падении
    if (audit.credits_spent > 0) {
      await sb.rpc("refund_credit", {
        p_user_id: audit.user_id,
        p_amount: audit.credits_spent,
      });
    }
    await sb
      .from("audits")
      .update({
        status: "failed",
        error: String(e).slice(0, 500),
      })
      .eq("id", audit_id);

    return json({ error: String(e).slice(0, 200) }, 500);
  }
});
