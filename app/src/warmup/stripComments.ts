// Comments in a gotcha demo explain the trap ("nothing declared std::cout yet"), which is what a warm-up card asks you to work out.
// So a card shows the program without its comments; the explanation after the answer shows it with them.

const IDENT = /[A-Za-z0-9_]/;

/** Is the `'` at `i` a digit separator (1'000'000, 0xFF'FF) rather than the start of a character literal? */
function isDigitSeparator(code: string, i: number): boolean {
  let j = i - 1;
  while (j >= 0 && /[0-9A-Za-z'.]/.test(code[j] as string)) j--;
  const token = code.slice(j + 1, i);
  return /^[0-9]/.test(token);
}

/** The raw-string delimiter if a raw string literal (R"delim( ... )delim") starts with the `"` at `i`, else null. */
function rawDelimiter(code: string, i: number): string | null {
  if (code[i - 1] !== "R") return null;
  // R must start the token, or follow an encoding prefix: R"..", u8R"..", uR"..", UR"..", LR"..".
  const before = code.slice(Math.max(0, i - 4), i - 1);
  const prefixOk = !IDENT.test(before.slice(-1)) || /(^|[^A-Za-z0-9_])(u8|u|U|L)$/.test(before);
  if (!prefixOk) return null;
  const open = code.indexOf("(", i + 1);
  if (open < 0) return null;
  const delim = code.slice(i + 1, open);
  return /^[^\s()\\]{0,16}$/.test(delim) ? delim : null;
}

/**
 * C++ source without its comments. String, character and raw string literals are left alone (a "//" inside a string is not a comment),
 * lines that held only a comment are removed, and trailing spaces left behind are trimmed. Everything else is kept as it was.
 */
export function stripComments(code: string): string {
  let out = "";
  const commentOnly = new Set<number>(); // output line numbers that had a comment and may now be blank
  let line = 0;
  let i = 0;
  const n = code.length;
  while (i < n) {
    const c = code[i] as string;
    const next = code[i + 1];
    if (c === "/" && next === "/") {
      // to the end of the line (a backslash at the end of a // comment continues it, as the compiler does)
      while (i < n && code[i] !== "\n") {
        if (code[i] === "\\" && code[i + 1] === "\n") {
          i += 2;
          line++;
          continue;
        }
        i++;
      }
      commentOnly.add(line);
      continue;
    }
    if (c === "/" && next === "*") {
      const end = code.indexOf("*/", i + 2);
      const body = code.slice(i, end < 0 ? n : end + 2);
      const newlines = body.split("\n").length - 1;
      // keep the line structure of a multi-line comment, and a space where an inline one separated two tokens
      out += newlines > 0 ? "\n".repeat(newlines) : " ";
      for (let k = 0; k <= newlines; k++) commentOnly.add(line + k);
      line += newlines;
      i = end < 0 ? n : end + 2;
      continue;
    }
    if (c === '"') {
      const delim = rawDelimiter(code, i);
      if (delim !== null) {
        const close = code.indexOf(`)${delim}"`, i);
        const end = close < 0 ? n : close + delim.length + 2;
        const lit = code.slice(i, end);
        out += lit;
        line += lit.split("\n").length - 1;
        i = end;
        continue;
      }
    }
    if (c === '"' || (c === "'" && !isDigitSeparator(code, i))) {
      let j = i + 1;
      while (j < n && code[j] !== c && code[j] !== "\n") j += code[j] === "\\" ? 2 : 1;
      out += code.slice(i, Math.min(n, j + 1));
      i = j + 1;
      continue;
    }
    if (c === "\n") line++;
    out += c;
    i++;
  }
  return out
    .split("\n")
    .map((l) => l.replace(/[ \t]+$/, ""))
    .filter((l, k) => !(commentOnly.has(k) && l.trim() === ""))
    .join("\n");
}
