// A watch expression is typed by the learner and evaluated by gdb at every step of a recorded run. gdb would also assign
// (x = 5, i++), read its own variables ($rip) and put strings into the program's memory ("abc"), any of which would change the
// run being watched, so they are refused. The same rule is in runner-image/zth-trace.py (which has the last word) and in
// app/src/debugger/watch.ts (which tells the learner before a run is wasted). Function calls are allowed: v.size(), at(3).

export const MAX_WATCHES = 8;
export const MAX_WATCH_LENGTH = 200;

/** Why this expression cannot be watched, or undefined when it can. */
export function watchProblem(expr: string): string | undefined {
  if (expr.trim() === "") return "Type an expression to watch.";
  if (expr.length > MAX_WATCH_LENGTH) return `A watch can be at most ${MAX_WATCH_LENGTH} characters.`;
  if (/[^\x20-\x7e]/.test(expr)) return "A watch can only use plain keyboard characters.";
  if (/[$`;"]/.test(expr)) return "A watch cannot use $, `, ; or double quotes.";
  if (expr.includes("++") || expr.includes("--") || /(<<|>>|[-+*/%&|^])=/.test(expr) || expr.replace(/==|!=|<=|>=/g, "  ").includes("="))
    return "A watch only looks at the program; it cannot change it (no =, ++ or --).";
  return undefined;
}
