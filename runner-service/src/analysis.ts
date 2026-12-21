import { z } from "zod";
import type { AnalysisResult } from "./types.js";

// What zth-run.py prints for mode "analyze". The sandbox is not trusted to be well-formed, so it is checked like a trace is.

const finding = z.object({
  tool: z.enum(["clang-tidy", "cppcheck"]),
  check: z.string().min(1).max(200),
  file: z.string().min(1).max(300),
  line: z.number().int().min(0).max(10_000_000),
  column: z.number().int().min(0).max(100_000),
  severity: z.enum(["error", "warning"]),
  message: z.string().max(2000),
  cwe: z.number().int().positive().max(100_000).optional(),
});

const analysis = z.object({
  findings: z.array(finding).max(300),
  total: z.number().int().min(0),
  tools: z.record(z.string(), z.enum(["ok", "timeout"])),
});

export function parseAnalysis(raw: unknown): AnalysisResult | null {
  const r = analysis.safeParse(raw);
  return r.success ? (r.data as AnalysisResult) : null;
}
