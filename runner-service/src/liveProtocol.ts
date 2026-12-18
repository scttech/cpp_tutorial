// What the browser may say in a live debugging session (messages are JSON text frames), and what it may be told.
// Every message is checked and then REBUILT from the checked fields before it goes to the container, so nothing the
// schema does not name can reach gdb.
import { z } from "zod";
import { consoleProblem } from "./liveConsole.js";
import { FILE_NAME, FLAG_ALLOWLIST, MAX_FILES, fileMap } from "./validate.js";
import { MAX_WATCHES, watchProblem } from "./watch.js";

const expression = z.string().superRefine((w, ctx) => {
  const problem = watchProblem(w);
  if (problem) ctx.addIssue({ code: "custom", message: problem });
});
const breakpointId = z.number().int().min(0).max(1_000_000);
export const MAX_BREAKPOINTS = 64;
/** One message from the browser carries at most this much text (the WebSocket refuses larger frames). */
export const MAX_MESSAGE_BYTES = 128 * 1024;
export const MAX_STDIN_CHUNK = 4096;

const breakpoint = z.object({
  id: breakpointId,
  file: z.string().regex(FILE_NAME).max(200),
  line: z.number().int().positive().max(1_000_000),
  condition: expression.optional(),
});

/** The first message: what to debug. */
export const startSchema = z.object({
  t: z.literal("start"),
  files: fileMap(MAX_FILES),
  flags: z.array(z.string()).max(16).default([]).refine((fs) => fs.every((f) => FLAG_ALLOWLIST.some((re) => re.test(f))), "flag not allowed"),
  libs: z.array(z.enum(["gtest", "gmock", "catch2", "doctest"])).max(4).default([]),
  /** Text the program can read before the learner types any (a lesson's sample input). */
  input: z.string().max(64 * 1024).optional(),
  breakpoints: z.array(breakpoint).max(MAX_BREAKPOINTS).default([]),
  watches: z.array(expression).max(MAX_WATCHES).default([]),
  memory: z.boolean().optional(),
});
export type LiveStart = z.infer<typeof startSchema>;

const simple = <T extends string>(t: T) => z.object({ t: z.literal(t) });
/** Every message after the first. */
export const commandSchema = z.discriminatedUnion("t", [
  simple("step"),
  simple("next"),
  simple("finish"),
  simple("continue"),
  simple("pause"),
  simple("stop"),
  simple("eof"),
  simple("ping"),
  breakpoint.extend({ t: z.literal("break") }),
  z.object({ t: z.literal("unbreak"), id: breakpointId }),
  z.object({ t: z.literal("watches"), list: z.array(expression).max(MAX_WATCHES) }),
  z.object({
    t: z.literal("console"),
    id: z.number().int().min(0).max(1_000_000_000),
    text: z.string().superRefine((s, ctx) => {
      const problem = consoleProblem(s);
      if (problem) ctx.addIssue({ code: "custom", message: problem });
    }),
  }),
  z.object({ t: z.literal("stdin"), d: z.string().max(MAX_STDIN_CHUNK) }),
]);
export type LiveCommand = z.infer<typeof commandSchema>;

/** The events the container may send on to the browser; anything else it prints is dropped. */
export const EVENT_TYPES = new Set(["compiled", "started", "running", "stopped", "output", "breakpoint", "console", "exited", "error", "limit", "ended"]);

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

function parse<T>(schema: z.ZodType<T>, raw: string): Parsed<T> {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, error: "not JSON" };
  }
  const r = schema.safeParse(json);
  if (r.success) return { ok: true, value: r.data };
  return { ok: false, error: r.error.issues.map((i) => `${i.path.join(".") || "(message)"}: ${i.message}`).slice(0, 3).join("; ") };
}

export const parseStart = (raw: string) => parse(startSchema, raw);
export const parseCommand = (raw: string) => parse(commandSchema, raw);
