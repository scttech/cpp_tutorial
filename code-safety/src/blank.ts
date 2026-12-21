// Pattern matching must not see comments or the inside of strings: a commented-out gets() is not a defect, and "system(" inside a
// message is not a call. Both versions keep every character in place (newlines included), so offsets still mean the same line and column.

export interface Blanked {
  /** Comments and the inside of string and character literals replaced by spaces. */
  code: string;
  /** Only comments replaced: string contents kept (for patterns about format strings and secrets). */
  text: string;
}

export function blank(src: string): Blanked {
  const code = src.split("");
  const text = src.split("");
  const wipe = (arr: string[], from: number, to: number) => {
    for (let k = from; k < to; k++) if (arr[k] !== "\n" && arr[k] !== "\r") arr[k] = " ";
  };
  const n = src.length;
  let i = 0;
  while (i < n) {
    const c = src[i]!;
    const d = src[i + 1];
    if (c === "/" && d === "/") {
      let j = i;
      // a backslash before the newline continues the comment
      while (j < n && !(src[j] === "\n" && src[j - 1] !== "\\" && !(src[j - 1] === "\r" && src[j - 2] === "\\"))) j++;
      wipe(code, i, j);
      wipe(text, i, j);
      i = j;
    } else if (c === "/" && d === "*") {
      const end = src.indexOf("*/", i + 2);
      const j = end < 0 ? n : end + 2;
      wipe(code, i, j);
      wipe(text, i, j);
      i = j;
    } else if (c === "R" && d === '"' && /\W/.test(src[i - 1] ?? " ") && /^R"([^()\\\s]{0,16})\(/.test(src.slice(i, i + 24))) {
      const delim = /^R"([^()\\\s]{0,16})\(/.exec(src.slice(i, i + 24))![1]!;
      const close = ")" + delim + '"';
      const end = src.indexOf(close, i);
      const j = end < 0 ? n : end + close.length;
      wipe(code, i + 3 + delim.length, end < 0 ? n : end);
      i = j;
    } else if (c === '"' || c === "'") {
      // a digit separator (1'000) is not a character literal
      if (c === "'" && /[0-9A-Fa-f]/.test(src[i - 1] ?? "") && /[0-9A-Fa-f]/.test(d ?? "")) {
        i++;
        continue;
      }
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== "\n") j += src[j] === "\\" ? 2 : 1;
      wipe(code, i + 1, Math.min(j, n));
      i = Math.min(j + 1, n);
    } else {
      i++;
    }
  }
  return { code: code.join(""), text: text.join("") };
}

/** Offsets of the start of every line, for turning an offset into a line and column. */
export function lineStarts(src: string): number[] {
  const starts = [0];
  for (let i = 0; i < src.length; i++) if (src[i] === "\n") starts.push(i + 1);
  return starts;
}

export function position(starts: number[], offset: number): { line: number; column: number } {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid]! <= offset) lo = mid;
    else hi = mid - 1;
  }
  return { line: lo + 1, column: offset - starts[lo]! + 1 };
}
