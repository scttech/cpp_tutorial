import { useEffect, useMemo, useRef, useState } from "react";
import { SEARCH_LIMIT, searchFiles } from "./searchFiles";
import type { SearchMatch } from "./searchFiles";

interface Props {
  /** Every file's current text (edits included). */
  files: Readonly<Record<string, string>>;
  /** Text to search for when the panel is opened (the editor's selection), and a counter that changes each time it is opened. */
  seed: { text: string; nonce: number };
  /** Open the file and select the match. */
  onOpen(file: string, match: SearchMatch): void;
}

// Characters of a long line kept before and after the match: the match must stay inside the narrow panel.
const BEFORE = 18;
const AFTER = 60;

/** A line of a result, shortened around the match, with the match marked. */
function Excerpt({ match }: { match: SearchMatch }) {
  const start = match.column - 1;
  const from = Math.max(0, start - BEFORE);
  const to = Math.min(match.text.length, start + match.length + AFTER);
  return (
    <>
      {from > 0 && "…"}
      {match.text.slice(from, start).trimStart()}
      <mark>{match.text.slice(start, start + match.length)}</mark>
      {match.text.slice(start + match.length, to)}
      {to < match.text.length && "…"}
    </>
  );
}

/** "Find in all files": plain-text search over the lesson's files, results grouped by file. */
export function SearchPanel({ files, seed, onOpen }: Props) {
  const [query, setQuery] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // Opening the panel (button or Ctrl+Shift+F) focuses the box, and a selection in the editor becomes the query.
  useEffect(() => {
    if (seed.nonce === 0) return; // not opened yet: do not take the focus when the page loads
    if (seed.text) setQuery(seed.text);
    input.current?.focus();
    input.current?.select();
  }, [seed.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const result = useMemo(() => searchFiles(files, query, { matchCase, wholeWord }), [files, query, matchCase, wholeWord]);
  const summary =
    query === ""
      ? "Type to search every file."
      : result.total === 0
        ? "No results."
        : `${result.truncated ? `First ${SEARCH_LIMIT}` : result.total} result${result.total === 1 ? "" : "s"} in ${result.files.length} file${result.files.length === 1 ? "" : "s"}${result.truncated ? " (narrow the search to see the rest)" : ""}.`;

  return (
    <div className="search-panel" role="search" aria-label="Find in all files">
      <label className="sr" htmlFor="search-query">
        Find in all files
      </label>
      <input
        id="search-query"
        ref={input}
        type="search"
        className="search-input"
        placeholder="Find in all files"
        value={query}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="search-options">
        <label>
          <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} /> Match case
        </label>
        <label>
          <input type="checkbox" checked={wholeWord} onChange={(e) => setWholeWord(e.target.checked)} /> Whole word
        </label>
      </div>
      <p className="search-summary" role="status" aria-live="polite">
        {summary}
      </p>
      <div className="search-results">
        {result.files.map((f) => (
          <section key={f.file} aria-label={`${f.file}, ${f.matches.length} result${f.matches.length === 1 ? "" : "s"}`}>
            <h4 className="search-file" title={f.file}>
              {f.file} <span className="search-count">{f.matches.length}</span>
            </h4>
            <ul>
              {f.matches.map((m) => (
                <li key={`${m.line}:${m.column}`}>
                  <button type="button" className="search-hit" aria-label={`${f.file}, line ${m.line}: ${m.text.trim()}`} onClick={() => onOpen(f.file, m)}>
                    <span className="search-line" aria-hidden="true">
                      {m.line}
                    </span>
                    <span className="search-text" aria-hidden="true">
                      <Excerpt match={m} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
