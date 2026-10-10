// packages/shared/report.schema.ts
// Контракт данных между AI-Engine и UI. Валидируется Zod.

import { z } from "zod";

export const Severity = z.enum([
  "critical",
  "high",
  "medium",
  "low",
  "informational",
  "gas",
]);

export const Finding = z.object({
  id: z.string(),
  severity: Severity,
  title: z.string().max(120),
  category: z.string(),
  location: z.object({
    file: z.string(),
    lines: z.string(),
  }),
  confidence: z.enum(["high", "medium", "low"]),
  description: z.string().max(800),
  impact: z.string().max(500),
  evidence: z.string().max(1200),
  attack_scenario: z.string().max(800).optional(),
  recommendation: z.string().max(800),
  references: z.array(z.string().url()).default([]),
});

export const GasOptimization = z.object({
  id: z.string(),
  location: z.object({ file: z.string(), lines: z.string() }),
  description: z.string().max(400),
  recommendation: z.string().max(400),
  estimated_savings: z.string().optional(),
});

export const AuditReport = z.object({
  meta: z.object({
    audit_id: z.string(),
    chain: z.enum(["ethereum", "base", "bsc", "polygon", "pulsechain"]),
    address: z.string(),
    compiler: z.string().optional(),
    source_hash: z.string(),
    source_lines: z.number(),
    generated_at: z.string(),
    model_stack: z.array(z.string()),
  }),
  executive_summary: z.object({
    overall_risk: z.enum(["critical", "high", "medium", "low", "none"]),
    verdict: z.enum([
      "do_not_deploy",
      "fix_before_deploy",
      "acceptable_with_notes",
      "looks_safe",
    ]),
    counts: z.object({
      critical: z.number(),
      high: z.number(),
      medium: z.number(),
      low: z.number(),
      informational: z.number(),
      gas: z.number(),
    }),
    key_points: z.array(z.string().max(200)).max(5),
  }),
  findings: z.array(Finding),
  gas_optimizations: z.array(GasOptimization).default([]),
  positive_notes: z.array(z.string().max(200)).default([]),
  limitations: z.array(z.string()).default([]),
  disclaimer: z.string(),
});

export type AuditReport = z.infer<typeof AuditReport>;
export type Finding = z.infer<typeof Finding>;
export type GasOptimization = z.infer<typeof GasOptimization>;
export type Severity = z.infer<typeof Severity>;
