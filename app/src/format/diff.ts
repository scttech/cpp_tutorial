/** A run of lines that the formatter would write differently. Lines are 1-based and refer to the ORIGINAL text. */
export interface Hunk {
  /** First original line of the run. For a pure insertion (`end === start - 1`) the new lines go before this line. */
  start: number;
  /** Last original line of the run. */
  end: number;
  /** What the formatter writes in their place (empty: it removes the lines). */
  lines: string[];
}

const split = (s: string): string[] => {
  const lines = s.replace(/\r\n/g, "\n").split("\n");
  if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop(); // the newline that ends the file is not a line
  return lines;
};

/** The runs of lines in which `after` differs from `before` (a longest-common-subsequence line diff; files here are small). */
export function lineHunks(before: string, after: string): Hunk[] {
  const a = split(before);
  const b = split(after);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const x = a.slice(head, a.length - tail);
  const y = b.slice(head, b.length - tail);
  if (x.length === 0 && y.length === 0) return [];

  // lcs[i][j]: longest common subsequence of x[i..] and y[j..]
  const lcs: Uint32Array[] = Array.from({ length: x.length + 1 }, () => new Uint32Array(y.length + 1));
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--) lcs[i]![j] = x[i] === y[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);

  const hunks: Hunk[] = [];
  let i = 0;
  let j = 0;
  let open: Hunk | null = null;
  const line = (k: number) => head + k + 1; // original line number of x[k]
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) {
      open = null;
      i++;
      j++;
    } else if (j < y.length && (i === x.length || lcs[i]![j + 1]! >= lcs[i + 1]![j]!)) {
      if (!open) hunks.push((open = { start: line(i), end: line(i) - 1, lines: [] }));
      open.lines.push(y[j]!);
      j++;
    } else {
      if (!open) hunks.push((open = { start: line(i), end: line(i) - 1, lines: [] }));
      open.end = line(i);
      i++;
    }
  }
  return hunks;
}
