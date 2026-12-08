import type { Breakpoint } from "./useDebugger";

/** The breakpoints that are set, with a way to clear them all. File names are shown only when there is more than one file. */
export function Breakpoints({ list, onClear, files = false }: Readonly<{ list: Breakpoint[]; onClear(): void; files?: boolean }>) {
  if (list.length === 0) return null;
  return (
    <p className="muted small dbg-bps">
      Breakpoints: {list.map((b) => (files ? `${b.file}:${b.line}` : `line ${b.line}`)).join(", ")}{" "}
      <button className="link" type="button" onClick={onClear}>
        Clear all
      </button>
    </p>
  );
}
