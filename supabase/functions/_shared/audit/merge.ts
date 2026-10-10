// supabase/functions/_shared/audit/merge.ts
// Детерминированный мерж Pass 1 + Pass 2. Никогда не доверяем LLM слепо.

import type { CandidateFinding } from "../llm/gemini.ts";
import type { ReviewedFinding } from "../llm/deepseek.ts";

export type MergedFinding = {
  id: string;
  category: string;
  title: string;
  severity: ReviewedFinding["final_severity"];
  confidence: ReviewedFinding["confidence"];
  file: string;
  lines: string;
  evidence: string;
  reason: string;
  mitigation: string | null;
  review_comment: string;
};

export function mergeFindings(
  candidates: CandidateFinding[],
  reviews: ReviewedFinding[],
): MergedFinding[] {
  const byId = new Map(reviews.map((r) => [r.id, r]));
  const out: MergedFinding[] = [];

  for (const c of candidates) {
    const r = byId.get(c.id);
    if (!r) continue;
    if (r.decision === "REJECT") continue;

    // lines_off=true — теряем доверие, понижаем confidence
    const confidence =
      r.lines_off && r.confidence === "high" ? "medium" : r.confidence;

    out.push({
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
    });
  }

  const order = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
    informational: 4,
  } as const;

  return out.sort(
    (a, b) => order[a.severity] - order[b.severity] || a.id.localeCompare(b.id),
  );
}
