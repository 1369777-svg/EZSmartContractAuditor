// supabase/functions/_shared/llm/client.ts
// Retry + timeout + извлечение JSON из ответа LLM.

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type LLMResult<T = unknown> = {
  data: T;
  raw: string;
  usage: { input_tokens: number; output_tokens: number };
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Достаёт JSON из ответа LLM: убирает ```json ... ``` обёртки и мусор до/после */
export function extractJson(text: string): string {
  let t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  const first = t.indexOf("{");
  const last = t.lastIndexOf("}");
  if (first === -1 || last === -1) throw new Error("no_json_found");
  return t.slice(first, last + 1);
}

/** Универсальный вызов LLM с retry и timeout */
export async function callLLM<T>(opts: {
  url: string;
  headers: Record<string, string>;
  body: unknown;
  parse: (json: unknown) => {
    text: string;
    usage: { input_tokens: number; output_tokens: number };
  };
  maxRetries?: number;
  timeoutMs?: number;
}): Promise<LLMResult<T>> {
  const { url, headers, body, parse, maxRetries = 2, timeoutMs = 90_000 } = opts;
  let lastErr: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      clearTimeout(timer);

      if (!res.ok) {
        const errText = await res.text();
        if (res.status === 429 || res.status >= 500) {
          lastErr = new Error(`llm_${res.status}: ${errText.slice(0, 300)}`);
          await sleep(1000 * Math.pow(2, attempt));
          continue;
        }
        throw new Error(`llm_${res.status}: ${errText.slice(0, 300)}`);
      }

      const json = await res.json();
      const { text, usage } = parse(json);
      const cleaned = extractJson(text);
      const data = JSON.parse(cleaned) as T;
      return { data, raw: text, usage };
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
      if (attempt < maxRetries) {
        await sleep(1000 * Math.pow(2, attempt));
        continue;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("llm_failed");
}

export function stripJsonFences(text: string): string {
  return extractJson(text);
}
