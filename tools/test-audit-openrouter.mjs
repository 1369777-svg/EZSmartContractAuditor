// tools/test-audit-openrouter.mjs
// Local AI pipeline test via OpenRouter (free code model).
// Source: PulseX Router (PulseChain) via Blockscout v2.

import "dotenv/config";
import { writeFile, mkdir } from "node:fs/promises";
import { keccak256, toHex } from "viem";

const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY;
if (!OPENROUTER_KEY) throw new Error("OPENROUTER_API_KEY missing in .env");

const CONTRACT = {
  chain: "pulsechain",
  address: "0x165C3410fC91EF562C50559f7d2289fEbed552d9",
  explorerApiV2: "https://api.scan.pulsechain.com/api/v2/smart-contracts",
};

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = "google/gemma-4-31b-it:free";
const MAX_OUTPUT_TOKENS = 16384;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function extractJson(text) {
  if (!text || typeof text !== "string") throw new Error("empty_text");
  let t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  const first = t.indexOf("{");
  const last = t.lastIndexOf("}");
  if (first === -1 || last === -1) throw new Error("no_json_found");
  return t.slice(first, last + 1);
}

async function callOpenRouter(systemPrompt, userPrompt, { temperature = 0.1 } = {}) {
  const body = {
    model: MODEL,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    temperature,
    max_tokens: MAX_OUTPUT_TOKENS,
  };

  for (let attempt = 0; attempt <= 2; attempt++) {
    try {
      const res = await fetch(OPENROUTER_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${OPENROUTER_KEY}`,
          "HTTP-Referer": "https://github.com/1369777-svg/EZSmartContractAuditor",
          "X-Title": "EZ Smart Contract Auditor Test",
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const txt = await res.text();
        if (res.status === 429 || res.status >= 500) {
          console.warn(`  openrouter ${res.status}, retry ${attempt + 1}/2`);
          await sleep(5000 * (attempt + 1));
          continue;
        }
        throw new Error(`openrouter_${res.status}: ${txt.slice(0, 400)}`);
      }
      const json = await res.json();
      const msg = json?.choices?.[0]?.message ?? {};
      const content = msg.content ?? "";
      const reasoning = msg.reasoning ?? "";

      // Free models may return empty content but put JSON inside reasoning.
      // Try content first; fallback to reasoning if content is empty.
      let text = content;
      if (!text || !text.includes("{")) {
        if (reasoning && reasoning.includes("{")) {
          console.warn(`  content empty, falling back to reasoning`);
          text = reasoning;
        }
      }
      if (!text) throw new Error("empty_content_and_reasoning");

      const usage = {
        input_tokens: json?.usage?.prompt_tokens ?? 0,
        output_tokens: json?.usage?.completion_tokens ?? 0,
      };
      return { text, usage, data: JSON.parse(extractJson(text)) };
    } catch (e) {
      const msg = String(e);
      // Do not retry on parse errors вЂ” content won't change on retry
      if (msg.includes("no_json_found") || msg.includes("empty_content")) {
        throw e;
      }
      if (attempt < 2) {
        await sleep(5000 * (attempt + 1));
        continue;
      }
      throw e;
    }
  }
}

async function fetchPulseXRouter() {
  console.log("[1/5] Fetching source from Blockscout v2...");
  const url = `${CONTRACT.explorerApiV2}/${CONTRACT.address}`;

  let lastErr;
  for (let attempt = 0; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "user-agent": "Mozilla/5.0 ez-audit-bot" },
      });
      if (res.status === 502 || res.status === 503 || res.status === 504) {
        console.warn(`  blockscout ${res.status}, retry ${attempt + 1}/4`);
        await sleep(3000 * (attempt + 1));
        lastErr = new Error(`blockscout_${res.status}`);
        continue;
      }
      if (!res.ok) {
        throw new Error(`blockscout_${res.status}: ${await res.text()}`);
      }
      const data = await res.json();
      if (!data?.source_code) {
        throw new Error(
          `source_not_verified: keys=${Object.keys(data ?? {}).join(",")}`,
        );
      }
      const code = String(data.source_code);
      const lines = code.split("\n").length;
      console.log(
        `  got ${lines} lines, name=${data.name}, compiler=${data.compiler_version}`,
      );
      return {
        code,
        lines,
        compiler: data.compiler_version ?? "unknown",
        name: data.name ?? "Contract",
      };
    } catch (e) {
      lastErr = e;
      if (attempt < 4) {
        console.warn(`  retry ${attempt + 1}/4: ${String(e).slice(0, 120)}`);
        await sleep(3000 * (attempt + 1));
        continue;
      }
    }
  }
  throw lastErr ?? new Error("blockscout_unreachable");
}

async function pass1Detector(source) {
  console.log("[2/5] Pass 1: Detector...");
  const system = "You output strict JSON only. No prose, no markdown, no explanation. Just the JSON object.";
  const user = `You are a senior smart contract security auditor. Analyze the Solidity source and detect vulnerabilities.

RULES:
- Every finding MUST include a verbatim snippet (1-15 lines) from the source as "evidence".
- If you cannot quote evidence, DO NOT report the finding.
- Categories: reentrancy, access-control, unchecked-call, tx-origin, integer-issues,
  oracle-manipulation, flash-loan, front-running, dos, signature-replay, randomness,
  proxy-issues, erc-pitfalls, business-logic, gas.
- Maximum 8 findings (keep it focused).
- Do NOT write any reasoning outside the JSON. Start your response with '{'.

OUTPUT strict JSON:
{
  "candidate_findings": [
    {
      "id": "C-01",
      "category": "...",
      "severity": "critical|high|medium|low|informational",
      "title": "...",
      "file": "Contract.sol",
      "lines": "120-134",
      "evidence": "<verbatim snippet>",
      "reason": "<1-3 sentences>"
    }
  ]
}

SOURCE CODE:
<contract>
${source}
</contract>`;

  const { data, usage } = await callOpenRouter(system, user);
  const out = data;
  if (!Array.isArray(out.candidate_findings)) throw new Error("p1_bad_shape");
  console.log(
    `  ${out.candidate_findings.length} candidates, tokens ${usage.input_tokens}+${usage.output_tokens}`,
  );
  return { out, usage };
}

async function pass2Verifier(source, candidates) {
  console.log("[3/5] Pass 2: Verifier...");
  const system = "You output strict JSON only. No prose, no markdown, no explanation. Just the JSON object.";
  const user = `You are a skeptical security reviewer. For each candidate finding, decide:
CONFIRM | DOWNGRADE | REJECT | UPGRADE.

Rules:
- Verify evidence snippet exists verbatim in source. If not -> REJECT.
- Check mitigating factors (ReentrancyGuard, onlyOwner, SafeMath, CEI).
- Consider Solidity >=0.8 overflow behavior.
- Do NOT write any reasoning outside the JSON. Start your response with '{'.

OUTPUT strict JSON:
{
  "reviewed": [
    {
      "id": "C-01",
      "decision": "CONFIRM|DOWNGRADE|REJECT|UPGRADE",
      "final_severity": "critical|high|medium|low|informational",
      "confidence": "high|medium|low",
      "lines_off": false,
      "mitigation_found": null,
      "comment": "1-3 sentences"
    }
  ]
}

SOURCE CODE:
<contract>
${source}
</contract>

CANDIDATES:
${JSON.stringify(candidates, null, 2)}`;

  const { data, usage } = await callOpenRouter(system, user);
  const out = data;
  if (!Array.isArray(out.reviewed)) throw new Error("p2_bad_shape");
  const confirmed = out.reviewed.filter((r) => r.decision !== "REJECT").length;
  console.log(
    `  ${confirmed}/${out.reviewed.length} confirmed, tokens ${usage.input_tokens}+${usage.output_tokens}`,
  );
  return { out, usage };
}

function merge(candidates, reviewed) {
  const byId = new Map(reviewed.map((r) => [r.id, r]));
  const order = { critical: 0, high: 1, medium: 2, low: 3, informational: 4 };
  return candidates
    .map((c) => {
      const r = byId.get(c.id);
      if (!r || r.decision === "REJECT") return null;
      const confidence =
        r.lines_off && r.confidence === "high" ? "medium" : r.confidence;
      return {
        id: c.id,
        category: c.category,
        title: c.title,
        severity: r.final_severity,
        confidence,
        file: c.file,
        lines: c.lines,
        evidence: c.evidence,
        reason: c.reason,
        mitigation: r.mitigation_found,
        review_comment: r.comment,
      };
    })
    .filter(Boolean)
    .sort(
      (a, b) =>
        order[a.severity] - order[b.severity] || a.id.localeCompare(b.id),
    );
}

async function pass3Reporter(meta, findings) {
  console.log("[4/5] Pass 3: Reporter...");
  const system = "You output strict JSON only. No prose, no markdown, no explanation. Just the JSON object.";
  const user = `You write the final audit report as strict JSON matching this schema:

{
  "meta": {
    "audit_id": string, "chain": string, "address": string,
    "compiler": string, "source_hash": string, "source_lines": number,
    "generated_at": string, "model_stack": string[]
  },
  "executive_summary": {
    "overall_risk": "critical|high|medium|low|none",
    "verdict": "do_not_deploy|fix_before_deploy|acceptable_with_notes|looks_safe",
    "counts": { "critical": int, "high": int, "medium": int, "low": int, "informational": int, "gas": int },
    "key_points": string[] (max 5)
  },
  "findings": [{
    "id": string, "severity": "critical|high|medium|low|informational|gas",
    "title": string, "category": string,
    "location": { "file": string, "lines": string },
    "confidence": "high|medium|low",
    "description": string, "impact": string, "evidence": string,
    "attack_scenario": string,
    "recommendation": string, "references": string[]
  }],
  "gas_optimizations": [],
  "positive_notes": string[],
  "limitations": string[],
  "disclaimer": "This report was generated by an AI-assisted service and does not constitute a formal security audit. It does not replace manual review by a professional auditor."
}

Rules:
- Include ONLY confirmed findings.
- Attack scenarios must be concrete.
- references use real URLs (swcregistry.io, eips.ethereum.org, docs.openzeppelin.com).
- Do NOT write any reasoning outside the JSON. Start your response with '{'.

META:
${JSON.stringify(meta, null, 2)}

CONFIRMED FINDINGS:
${JSON.stringify(findings, null, 2)}`;

  const { data, usage } = await callOpenRouter(system, user, { temperature: 0.2 });
  return { report: data, usage };
}

async function main() {
  const t0 = Date.now();

  const src = await fetchPulseXRouter();
  const hash = keccak256(toHex(src.code));

  const p1 = await pass1Detector(src.code);
  const p2 = await pass2Verifier(src.code, p1.out);
  const merged = merge(p1.out.candidate_findings, p2.out.reviewed);
  console.log(`  merged: ${merged.length} findings`);

  const meta = {
    audit_id: `test-${Date.now()}`,
    chain: CONTRACT.chain,
    address: CONTRACT.address,
    compiler: src.compiler,
    source_hash: hash,
    source_lines: src.lines,
    generated_at: new Date().toISOString(),
    model_stack: [MODEL, MODEL, MODEL],
  };

  const p3 = await pass3Reporter(meta, merged);

  const totalTokens =
    p1.usage.input_tokens + p1.usage.output_tokens +
    p2.usage.input_tokens + p2.usage.output_tokens +
    p3.usage.input_tokens + p3.usage.output_tokens;

  console.log(`[5/5] Done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log(`  Total tokens: ${totalTokens} (free model, $0)`);

  await mkdir("reports", { recursive: true });
  const outPath = `reports/test-${Date.now()}.json`;
  await writeFile(outPath, JSON.stringify(p3.report, null, 2), "utf8");
  console.log(`  Report saved: ${outPath}`);

  console.log("\n=== EXECUTIVE SUMMARY ===");
  console.log(JSON.stringify(p3.report.executive_summary, null, 2));
}

main().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});
