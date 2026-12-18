// The debugger's recording (mode "debug"): written by runner-image/zth-trace.py inside the sandbox.
// The sandbox runs untrusted code, so the recording is checked here before it is passed on: its shape, its sizes, and that
// every id points at something that exists. A recording that fails the check is dropped, never forwarded.
import { z } from "zod";
import type { DebugTrace, DebugValue } from "./types.js";

const MAX_STEPS = 5000;
const MAX_TABLE = 200_000;
const MAX_TEXT = 1000;
const MAX_CHILDREN = 64;
const MAX_STACK = 64;
const MAX_WATCHES = 8;

const text = z.string().max(MAX_TEXT);
const id = z.number().int().nonnegative();

const value: z.ZodType<DebugValue> = z.lazy(() =>
  z.object({
    v: text,
    c: z.array(z.tuple([text, value])).max(MAX_CHILDREN).optional(),
    more: z.number().int().positive().optional(),
    x: z.boolean().optional(),
    a: z.string().regex(/^0x[0-9a-f]{1,16}$/).optional(),
    z: z.number().int().nonnegative().max(2 ** 40).optional(),
    r: z.enum(["stack", "heap", "global", "lib"]).optional(),
    b: z.string().regex(/^([0-9a-f]{2}){1,64}$/).optional(),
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
        w: id.optional(),
        c: z.array(id).max(MAX_WATCHES).optional(),
      }),
    )
    .max(MAX_STEPS),
  frames: z
    .array(z.object({ fn: text, file: text, line: z.number().int().nonnegative(), vars: z.array(variable).max(500).nullable() }))
    .max(MAX_TABLE),
  globals: z.array(z.array(variable).max(500)).max(MAX_TABLE),
  values: z.array(value).max(MAX_TABLE),
  watches: z.array(text).max(MAX_WATCHES).optional(),
  watchSets: z.array(z.array(z.tuple([text, id])).max(MAX_WATCHES)).max(MAX_TABLE).optional(),
  conditions: z.array(z.object({ file: text, line: z.number().int().positive(), expr: text })).max(MAX_WATCHES).optional(),
  conditionErrors: z.array(text.nullable()).max(MAX_WATCHES).optional(),
  memory: z.boolean().optional(),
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
    t.steps.every((s) => s.s.every((f) => f < t.frames.length) && s.g < t.globals.length && s.d >= s.s.length) &&
    t.steps.every((s) => s.w === undefined || (t.watchSets !== undefined && s.w < t.watchSets.length)) &&
    t.steps.every((s) => (s.c ?? []).every((c) => c < (t.conditions?.length ?? 0))) &&
    (t.watchSets ?? []).every((set) => set.length === (t.watches?.length ?? 0) && set.every(([, v]) => v < t.values.length));
  return ok ? t : undefined;
}
