import { buildTree, visibleItems } from "./fileTreeModel";

export interface SearchOptions {
  matchCase: boolean;
  wholeWord: boolean;
}

export interface SearchMatch {
  /** 1-based, as the editor counts. */
  line: number;
  /** 1-based column of the first character of the match. */
  column: number;
  /** The match's length in characters. */
  length: number;
  /** The whole line, with the trailing carriage return removed. */
  text: string;
}

export interface FileMatches {
  file: string;
  matches: SearchMatch[];
}

export interface SearchResult {
  files: FileMatches[];
  /** Matches found (stops counting at the limit). */
  total: number;
  /** True when the search stopped at the limit and there may be more. */
  truncated: boolean;
}

export const SEARCH_LIMIT = 300;

const isWordChar = (c: string | undefined): boolean => c !== undefined && /[A-Za-z0-9_]/.test(c);

/** The lesson's files in the order the file tree shows them (folders first), so results read like the tree. */
export function filesInTreeOrder(files: readonly string[]): string[] {
  return visibleItems(buildTree(files), new Set())
    .filter((i) => i.node.kind === "file")
    .map((i) => i.node.path);
}

/** Plain-text search over every file's current contents. An empty query finds nothing. */
export function searchFiles(contents: Readonly<Record<string, string>>, query: string, options: SearchOptions, limit = SEARCH_LIMIT): SearchResult {
  const result: SearchResult = { files: [], total: 0, truncated: false };
  if (query === "") return result;
  const needle = options.matchCase ? query : query.toLowerCase();
  for (const file of filesInTreeOrder(Object.keys(contents))) {
    const matches: SearchMatch[] = [];
    const lines = contents[file]!.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const text = lines[i]!.replace(/\r$/, "");
      const hay = options.matchCase ? text : text.toLowerCase();
      for (let at = hay.indexOf(needle); at !== -1; at = hay.indexOf(needle, at + needle.length)) {
        if (options.wholeWord && (isWordChar(hay[at - 1]) || isWordChar(hay[at + needle.length]))) continue;
        if (result.total >= limit) {
          result.truncated = true;
          if (matches.length > 0) result.files.push({ file, matches });
          return result;
        }
        matches.push({ line: i + 1, column: at + 1, length: needle.length, text });
        result.total++;
      }
    }
    if (matches.length > 0) result.files.push({ file, matches });
  }
  return result;
}
