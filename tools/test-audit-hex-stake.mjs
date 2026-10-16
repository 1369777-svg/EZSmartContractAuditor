// tools/test-audit-hex-stake.mjs
// Local AI pipeline test on extracted HEX staking section.
// Reads local file test-hex-stake.sol (not fetched from API).

import "dotenv/config";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { keccak256, toHex } from "viem";

const DEEPSEEK_KEY = process.env.DEEPSEEK_API_KEY;
if (!DEEPSEEK_KEY) throw new Error("DEEPSEEK_API_KEY missing in .env");

const SOURCE_FILE = "test-hex-stake.sol";
const CONTRACT_META = {
  chain: "pulsechain",
  address: "0x2b591e99afE9f32eAA6214f7B7629768c40Eeb39",
  contractName: "HEX (staking section)",
};

const DEEPSEEK_URL = "https://api.deepseek.com/chat/completions";
const MODEL = "deepseek-chat";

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

async function callDeepSeek(systemPrompt, userPrompt, { temperature = 0.1 } = {}) {
  const body = {
    model: MODEL,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    temperature,
    max_tokens: 8192,
    response_format: { type: "json_object" },
  };

  for (let attempt = 0; attempt <= 2; attempt++) {
    try {
      const res = await fetch(DEEPSEEK_URL, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${DEEPSEEK_KEY}`,
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const txt = await res.text();
        if (res.status === 429 || res.status >= 500) {
          console.warn(`  deepseek ${res.status}, retry ${attempt + 1}/2`);
          await sleep(5000 * (attempt + 1));
          continue;
        }
        throw new Error(`deepseek_${res.status}: ${txt.slice(0, 400)}`);
      }
      const json = await res.json();
      const text = json?.choices?.[0]?.message?.content ?? "";
      const usage = {
        input_tokens: json?.usage?.prompt_tokens ?? 0,
        output_tokens: json?.usage?.completion_tokens ?? 0,
        cached_tokens: json?.usage?.prompt_cache_hit_tokens ?? 0,
      };
      return { text, usage, data: JSON.parse(extractJson(text)) };
    } catch (e) {
      const msg = String(e);
      if (msg.includes("no_json_found") || msg.includes("empty_text")) {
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

async function loadSource() {
  console.log(`[1/5] Loading local source: ${SOURCE_FILE}...`);
  const code = await readFile(SOURCE_FILE, "utf8");
  const lines = code.split("\n").length;
  console.log(`  got ${lines} lines`);
  return { code, lines };
}

async function pass1Detector(source) {
  console.log("[2/5] Pass 1: Detector (DeepSeek V3)...");
  const system = "You output strict JSON only. No prose, no markdown.";
  const user = `You are a senior smart contract security auditor. Analyze the Solidity source and detect vulnerabilities.

CONTEXT:
- This is a PARTIAL extraction of HEX (staking-related functions only) on PulseChain.
- Solidity 0.5.13 — no built-in overflow checks.
- Focus on staking logic: reward calculation, penalty handling, access control, arithmetic, edge cases.

RULES:
- Every finding MUST include a verbatim snippet (1-15 lines) from the source as "evidence".
- If you cannot quote evidence, DO NOT report the finding.
- Categories: reentrancy, access-control, unchecked-call, tx-origin, integer-issues,
  oracle-manipulation, flash-loan, front-running, dos, signature-replay, randomness,
  proxy-issues, erc-pitfalls, business-logic, gas.
- Maximum 10 findings (keep it focused).

OUTPUT strict JSON:
{
  "candidate_findings": [
    {
      "id": "C-01",
      "category": "...",
      "severity": "critical|high|medium|low|informational",
      "title": "...",
      "file": "HEX.sol",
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

  const { data, usage } = await callDeepSeek(system, user);
  const out = data;
  if (!Array.isArray(out.candidate_findings)) throw new Error("p1_bad_shape");
  console.log(
    `  ${out.candidate_findings.length} candidates, tokens ${usage.input_tokens}+${usage.output_tokens} (cached: ${usage.cached_tokens})`,
  );
  return { out, usage };
}

async function pass2Verifier(source, candidates) {
  console.log("[3/5] Pass 2: Verifier (DeepSeek V3)...");
  const system = "You output strict JSON only. No prose, no markdown.";
  const user = `You are a skeptical security reviewer. For each candidate finding, decide:
CONFIRM | DOWNGRADE | REJECT | UPGRADE.

Rules:
- Verify evidence snippet exists verbatim in source. If not -> REJECT.
- Check mitigating factors (SafeMath, own modifiers, checks-effects-interactions).
- Consider Solidity 0.5.13 — manual overflow checks expected.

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

  const { data, usage } = await callDeepSeek(system, user);
  const out = data;
  if (!Array.isArray(out.reviewed)) throw new Error("p2_bad_shape");
  const confirmed = out.reviewed.filter((r) => r.decision !== "REJECT").length;
  console.log(
    `  ${confirmed}/${out.reviewed.length} confirmed, tokens ${usage.input_tokens}+${usage.output_tokens} (cached: ${usage.cached_tokens})`,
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
  console.log("[4/5] Pass 3: Reporter (DeepSeek V3)...");
  const system = "You output strict JSON only. No prose, no markdown.";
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
- NOTE: This audit covers only the staking section of HEX, not the full contract.

META:
${JSON.stringify(meta, null, 2)}

CONFIRMED FINDINGS:
${JSON.stringify(findings, null, 2)}`;

  const { data, usage } = await callDeepSeek(system, user, { temperature: 0.2 });
  return { report: data, usage };
}

function usdCost(input, output, cached) {
  const cachedCost = (cached * 0.028) / 1_000_000;
  const inputCost = ((input - cached) * 0.28) / 1_000_000;
  const outputCost = (output * 0.42) / 1_000_000;
  return cachedCost + inputCost + outputCost;
}

async function main() {
  const t0 = Date.now();

  const src = await loadSource();
  const hash = keccak256(toHex(src.code));

  const p1 = await pass1Detector(src.code);
  const p2 = await pass2Verifier(src.code, p1.out);
  const merged = merge(p1.out.candidate_findings, p2.out.reviewed);
  console.log(`  merged: ${merged.length} findings`);

  const meta = {
    audit_id: `test-hex-stake-${Date.now()}`,
    chain: CONTRACT_META.chain,
    address: CONTRACT_META.address,
    compiler: "v0.5.13",
    source_hash: hash,
    source_lines: src.lines,
    generated_at: new Date().toISOString(),
    model_stack: [MODEL, MODEL, MODEL],
  };

  const p3 = await pass3Reporter(meta, merged);

  const totalIn = p1.usage.input_tokens + p2.usage.input_tokens + p3.usage.input_tokens;
  const totalOut = p1.usage.output_tokens + p2.usage.output_tokens + p3.usage.output_tokens;
  const totalCached = p1.usage.cached_tokens + p2.usage.cached_tokens + p3.usage.cached_tokens;
  const cost = usdCost(totalIn, totalOut, totalCached);

  console.log(`[5/5] Done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log(
    `  Tokens: in=${totalIn} (cached=${totalCached}), out=${totalOut}`,
  );
  console.log(`  Cost: $${cost.toFixed(4)}`);

  await mkdir("reports", { recursive: true });
  const outPath = `reports/hex-stake-${Date.now()}.json`;
  await writeFile(outPath, JSON.stringify(p3.report, null, 2), "utf8");
  console.log(`  Report saved: ${outPath}`);

  console.log("\n=== EXECUTIVE SUMMARY ===");
  console.log(JSON.stringify(p3.report.executive_summary, null, 2));
}

main().catch((e) => {
  console.error("FAILED:", e);
  process.exit(1);
});