// supabase/functions/_shared/llm/gemini.ts
// Pass 1: детектор уязвимостей на Gemini 2.0 Flash.

import { ENV } from "../env.ts";
import { callLLM } from "./client.ts";

const MODEL = "gemini-2.0-flash";
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${ENV.GEMINI_API_KEY}`;

export type CandidateFinding = {
  id: string;
  category: string;
  severity: "critical" | "high" | "medium" | "low" | "informational";
  title: string;
  file: string;
  lines: string;
  evidence: string;
  reason: string;
};

export type DetectorOutput = {
  candidate_findings: CandidateFinding[];
  gas_candidates: Array<{
    file: string;
    lines: string;
    evidence: string;
    note: string;
  }>;
};

export async function runGeminiDetector(
  source: string,
  promptTemplate: string,
): Promise<{
  out: DetectorOutput;
  cost: { input_tokens: number; output_tokens: number };
}> {
  const prompt = promptTemplate.replace("{{SOURCE}}", source);

  const { data, usage } = await callLLM<DetectorOutput>({
    url: URL,
    headers: { "content-type": "application/json" },
    body: {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json",
        maxOutputTokens: 8192,
      },
    },
    parse: (json: any) => {
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      const usageMeta = json?.usageMetadata ?? {};
      return {
        text,
        usage: {
          input_tokens: usageMeta.promptTokenCount ?? 0,
          output_tokens: usageMeta.candidatesTokenCount ?? 0,
        },
      };
    },
  });

  if (!Array.isArray(data.candidate_findings)) {
    throw new Error("gemini_bad_shape");
  }
  return { out: data, cost: usage };
}
