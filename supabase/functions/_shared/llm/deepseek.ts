// supabase/functions/_shared/llm/deepseek.ts
// Pass 2: верификатор findings на DeepSeek V3 (OpenAI-совместимый API).

import { ENV } from "../env.ts";
import { callLLM } from "./client.ts";

const MODEL = "deepseek-chat";
const URL = "https://api.deepseek.com/v1/chat/completions";

export type ReviewDecision = "CONFIRM" | "DOWNGRADE" | "REJECT" | "UPGRADE";

export type ReviewedFinding = {
  id: string;
  decision: ReviewDecision;
  final_severity: "critical" | "high" | "medium" | "low" | "informational";
  confidence: "high" | "medium" | "low";
  lines_off: boolean;
  mitigation_found: string | null;
  comment: string;
};

export type VerifierOutput = { reviewed: ReviewedFinding[] };

export async function runDeepSeekVerifier(
  source: string,
  candidates: unknown,
  promptTemplate: string,
): Promise<{
  out: VerifierOutput;
  cost: { input_tokens: number; output_tokens: number };
}> {
  const prompt = promptTemplate
    .replace("{{SOURCE}}", source)
    .replace("{{CANDIDATES_JSON}}", JSON.stringify(candidates, null, 2));

  const { data, usage } = await callLLM<VerifierOutput>({
    url: URL,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${ENV.DEEPSEEK_API_KEY}`,
    },
    body: {
      model: MODEL,
      messages: [
        {
          role: "system",
          content:
            "You are a strict JSON-only API. Never wrap output in prose.",
        },
        { role: "user", content: prompt },
      ],
      temperature: 0.1,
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

  if (!Array.isArray(data.reviewed)) throw new Error("deepseek_bad_shape");
  return { out: data, cost: usage };
}
