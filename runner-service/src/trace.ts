// The Playground debugger's recording (mode "debug"): written by runner-image/zth-trace.py inside the sandbox.
// The sandbox runs untrusted code, so the recording is checked here before it is passed on: its shape, its sizes, and that
// every id points at something that exists. A recording that fails the check is dropped, never forwarded.
import { z } from "zod";
import type { DebugTrace, DebugValue } from "./types.js";

const MAX_STEPS = 5000;
const MAX_TABLE = 200_000;
const MAX_TEXT = 1000;
const MAX_CHILDREN = 64;
const MAX_STACK = 64;

const text = z.string().max(MAX_TEXT);
const id = z.number().int().nonnegative();

const value: z.ZodType<DebugValue> = z.lazy(() =>
  z.object({
    v: text,
    c: z.array(z.tuple([text, value])).max(MAX_CHILDREN).optional(),
    more: z.number().int().positive().optional(),
  }),
);

const variable = z.tuple([text, text, id]);

const schema = z.object({
  steps: z
    .array(
      z.object({
        s: z.array(id).min(1).max(MAX_STACK),
        d: z.number().int().positive(),
        g: z.number().int().min(-1),
        o: z.number().int().nonnegative(),
        e: z.number().int().nonnegative(),
      }),
    )
    .max(MAX_STEPS),
  frames: z
    .array(z.object({ fn: text, file: text, line: z.number().int().nonnegative(), vars: z.array(variable).max(500).nullable() }))
    .max(MAX_TABLE),
  globals: z.array(z.array(variable).max(500)).max(MAX_TABLE),
  values: z.array(value).max(MAX_TABLE),
  end: z.object({
    reason: z.enum(["exited", "signal", "steps", "size", "time", "error"]),
    exitCode: z.number().int().optional(),
    signal: z.string().regex(/^SIG[A-Z0-9]+$/).optional(),
    message: text.optional(),
  }),
});

/** The recording if it is well formed and consistent, else undefined. */
export function parseTrace(raw: unknown): DebugTrace | undefined {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return undefined;
  const t = parsed.data;
  const varsOk = (vs: [string, string, number][]) => vs.every(([, , v]) => v < t.values.length);
  const ok =
    t.frames.every((f) => f.vars === null || varsOk(f.vars)) &&
    t.globals.every(varsOk) &&
    t.steps.every((s) => s.s.every((f) => f < t.frames.length) && s.g < t.globals.length && s.d >= s.s.length);
  return ok ? t : undefined;
}
