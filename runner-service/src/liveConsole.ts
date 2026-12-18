// The console of a live debugging session passes a learner's line to gdb, so it accepts only a short list of commands that
// look at the program: nothing that runs a shell or Python, loads a file, changes a variable or calls into gdb's own state.
// runner-image/zth-live.py has the same grammar and has the last word (it rebuilds each command from its parts); this copy
// refuses a bad line before it reaches the container, and tells the learner what is accepted.
import { watchProblem } from "./watch.js";

export const CONSOLE_HELP = "print EXPR, print/x EXPR, ptype EXPR, whatis EXPR, x/4dw EXPR, bt, up, down, info locals, info args, watch EXPR, delete N";

const WITH_EXPR = [
  /^(?:print|p|inspect)(?:\/[xduotacfsz])?\s+(.+)$/,
  /^(?:ptype|whatis)\s+(.+)$/,
  /^x(?:\/(?:\d{1,3})?[xduotacfszi]?[bhwg]?)?\s+(.+)$/,
  /^watch\s+(.+)$/,
];
const NO_EXPR = [/^(?:bt|backtrace|where)(?:\s+\d{1,3})?$/, /^(?:up|down)(?:\s+\d{1,2})?$/, /^info\s+(?:locals|args)$/, /^delete\s+\d{1,6}$/];

export const MAX_CONSOLE_LENGTH = 240;

/** Why this console line is refused, or undefined when it is one of the accepted forms. */
export function consoleProblem(raw: string): string | undefined {
  if (/[^\x20-\x7e]/.test(raw.trim())) return "Type one command in plain keyboard characters."; // before blanks are collapsed: a newline is not a space
  const text = raw.trim().split(/\s+/).join(" ");
  if (text === "" || text.length > MAX_CONSOLE_LENGTH) return "Type one command in plain keyboard characters.";
  for (const re of WITH_EXPR) {
    const m = re.exec(text);
    if (!m) continue;
    const expr = (m[1] ?? "").trim();
    return watchProblem(expr) ?? (expr.startsWith("-") ? "An expression cannot start with -." : undefined);
  }
  if (NO_EXPR.some((re) => re.test(text))) return undefined;
  return `The console accepts: ${CONSOLE_HELP}`;
}
