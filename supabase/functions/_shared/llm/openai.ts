// supabase/functions/_shared/llm/openai.ts
// Pass 3: генерация финального отчёта на GPT-4o-mini + Zod-валидация.

import { ENV } from "../env.ts";
import { callLLM } from "./client.ts";
import {
  AuditReport,
  AuditReportSchema,
} from "../../../packages/shared/report.schema.ts";

const MODEL = "gpt-4o-mini";
const URL = "https://api.openai.com/v1/chat/completions";

export async function runGpt4oReport(
  payload: {
    meta: Record<string, unknown>;
    findings: unknown;
    positives: string[];
    schemaJson: string;
  },
  promptTemplate: string,
): Promise<{
  report: AuditReport;
  cost: { input_tokens: number; output_tokens: number };
}> {
  let prompt = promptTemplate
    .replace("{{ZOD_JSON_SCHEMA}}", payload.schemaJson)
    .replace("{{META_JSON}}", JSON.stringify(payload.meta, null, 2))
    .replace("{{MERGED_FINDINGS_JSON}}", JSON.stringify(payload.findings, null, 2))
    .replace("{{POSITIVES}}", JSON.stringify(payload.positives, null, 2));

  let lastErr: unknown;
  const maxAttempts = 2;

  for (let attempt = 0; attempt <= maxAttempts; attempt++) {
    const { data, usage } = await callLLM<unknown>({
      url: URL,
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${ENV.OPENAI_API_KEY}`,
      },
      body: {
        model: MODEL,
        messages: [
          {
            role: "system",
            content:
              "You output STRICT JSON matching the given schema. No prose.",
          },
          { role: "user", content: prompt },
        ],
        temperature: 0.2,
        response_format: { type: "json_object" },
        max_tokens: 8192,
      },
      parse: (json: any) => ({
        text: json?.choices?.[0]?.message?.content ?? "",
        usage: {
          input_tokens: json?.usage?.prompt_tokens ?? 0,
          output_tokens: json?.usage?.completion_tokens ?? 0,
        },
      }),
    });

    const parsed = AuditReportSchema.safeParse(data);
    if (parsed.success) {
      return { report: parsed.data, cost: usage };
    }

    lastErr = parsed.error;
    prompt += `\n\nYour previous output failed schema validation:\n${JSON.stringify(
      parsed.error.flatten(),
      null,
      2,
    )}\nFix and return ONLY valid JSON.`;
  }

  throw new Error(`report_schema_invalid: ${String(lastErr)}`);
}
