import { z } from "zod";
import type { Config } from "./config.js";
import type { RunRequest } from "./types.js";
import { MAX_WATCHES, watchProblem } from "./watch.js";

const MODES = ["run", "test", "grade", "debug", "analyze"] as const;

export const FILE_NAME = /^[A-Za-z0-9_][A-Za-z0-9_\-./]*$/;
export const MAX_FILES = 40;
/** Hidden test material can be bulky: a grader may carry one altered copy of the code per mutation. */
const MAX_TEST_FILES = 64;
const MAX_FILE_BYTES = 128 * 1024;

/** Only these compiler flags may be passed through. Anything else is rejected. */
export const FLAG_ALLOWLIST: RegExp[] = [
  /^-std=c\+\+(17|20|23|2a|2b)$/,
  /^-W(all|extra|pedantic|error|shadow|conversion|sign-conversion|no-[a-z\-]+|error=[a-z\-]+)$/,
  /^-O[0-3sz]?$/,
  /^-g$/,
  /^-pthread$/,
  /^-fno-(exceptions|rtti|omit-frame-pointer)$/,
  /^-fsanitize=(address|undefined|thread)(,(address|undefined))?$/,
  /^-fno-sanitize-recover=all$/,
  /^-D[A-Za-z_][A-Za-z0-9_]*(=[A-Za-z0-9_.\-]*)?$/,
];

export const fileMap = (maxFiles: number) =>
  z
    .record(z.string(), z.string().max(MAX_FILE_BYTES))
    .refine((m) => Object.keys(m).length <= maxFiles, "too many files")
    .refine((m) => Object.keys(m).every((n) => FILE_NAME.test(n) && !n.split("/").includes("..")), "invalid file name");

export const runBodySchema = z.object({
  mode: z.enum(MODES).default("run"),
  userFiles: fileMap(MAX_FILES),
  testFiles: fileMap(MAX_TEST_FILES).default({}),
  flags: z
    .array(z.string())
    .max(16)
    .default([])
    .refine((fs) => fs.every((f) => FLAG_ALLOWLIST.some((re) => re.test(f))), "flag not allowed"),
  libs: z.array(z.enum(["gtest", "gmock", "catch2", "doctest"])).max(4).default([]),
  analyzers: z
    .array(
      z.object({
        tool: z.enum(["clang-tidy", "cppcheck", "clang-format"]),
        files: z.array(z.string().regex(FILE_NAME)).min(1).max(MAX_FILES),
        checks: z.string().regex(/^[A-Za-z0-9*,\-_.+ ]+$/).max(500).optional(),
        config: z.string().regex(FILE_NAME).optional(),
      }),
    )
    .max(4)
    .default([]),
  analysis: z
    .object({
      tidy: z.array(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9\-.]*$/).max(120)).max(400),
      cppcheck: z.boolean(),
    })
    .optional(),
  stdin: z.string().max(64 * 1024).optional(),
  debugTest: z.string().min(1).max(500).optional(),
  memory: z.boolean().optional(),
  conditions: z
    .array(
      z.object({
        file: z.string().regex(FILE_NAME).max(200),
        line: z.number().int().positive().max(1_000_000),
        expr: z.string().superRefine((w, ctx) => {
          const problem = watchProblem(w);
          if (problem) ctx.addIssue({ code: "custom", message: problem });
        }),
      }),
    )
    .max(MAX_WATCHES)
    .optional(),
  watches: z
    .array(z.string().superRefine((w, ctx) => {
      const problem = watchProblem(w);
      if (problem) ctx.addIssue({ code: "custom", message: problem });
    }))
    .max(MAX_WATCHES)
    .optional(),
  limits: z
    .object({
      wallMs: z.number().int().positive().optional(),
      memoryMb: z.number().int().positive().optional(),
      maxOutputBytes: z.number().int().positive().optional(),
    })
    .default({}),
})
  .refine((b) => b.mode !== "analyze" || b.analysis !== undefined, { message: "mode analyze needs analysis", path: ["analysis"] })
  .refine((b) => b.analysis === undefined || b.mode === "analyze", { message: "analysis needs mode analyze", path: ["analysis"] })
  .refine((b) => b.debugTest === undefined || b.mode === "debug", { message: "debugTest needs mode debug", path: ["debugTest"] })
  .refine((b) => b.watches === undefined || b.mode === "debug", { message: "watches needs mode debug", path: ["watches"] })
  .refine((b) => b.memory === undefined || b.mode === "debug", { message: "memory needs mode debug", path: ["memory"] })
  .refine((b) => b.conditions === undefined || b.mode === "debug", { message: "conditions needs mode debug", path: ["conditions"] });

export type RunBody = z.infer<typeof runBodySchema>;

/** Fill defaults and clamp limits to the server's ceilings. */
export function normalize(body: RunBody, cfg: Config): RunRequest & { mode: (typeof MODES)[number] } {
  const c = cfg.ceilings;
  return {
    mode: body.mode,
    userFiles: body.userFiles,
    testFiles: body.testFiles,
    flags: body.flags,
    libs: body.libs,
    analyzers: body.analyzers,
    stdin: body.stdin ?? "",
    ...(body.debugTest !== undefined ? { debugTest: body.debugTest } : {}),
    ...(body.watches !== undefined ? { watches: body.watches } : {}),
    ...(body.conditions !== undefined ? { conditions: body.conditions } : {}),
    ...(body.memory ? { memory: true } : {}),
    ...(body.analysis !== undefined ? { analysis: body.analysis } : {}),
    limits: {
      wallMs: Math.min(body.limits.wallMs ?? 5000, c.wallMs),
      memoryMb: Math.min(body.limits.memoryMb ?? 256, c.memoryMb),
      maxOutputBytes: Math.min(body.limits.maxOutputBytes ?? 65536, c.maxOutputBytes),
    },
  };
}
