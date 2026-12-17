import { useState } from "react";
import type { Breakpoint } from "./useDebugger";
import { watchProblem } from "./watch";

interface Props {
  list: Breakpoint[];
  onClear(): void;
  /** Change a breakpoint's condition and hit count; the parent records the run again when a condition changed. */
  onEdit?(b: Breakpoint, edit: { condition?: string; hits?: number }): void;
  /** File names are shown only when there is more than one file. */
  files?: boolean;
  /** Why a condition could not be evaluated, from the recording in view ("file:line" -> message). */
  problems?: ReadonlyMap<string, string>;
}

const where = (b: Breakpoint, files: boolean) => (files ? `${b.file}:${b.line}` : `line ${b.line}`);
const key = (b: Breakpoint) => `${b.file}:${b.line}`;

/** The breakpoints that are set, with a way to clear them all and to give each a condition ("only when i == 5") and a hit count
 *  ("from the 3rd time"). */
export function Breakpoints({ list, onClear, onEdit, files = false, problems }: Readonly<Props>) {
  const [editing, setEditing] = useState<string | null>(null);
  if (list.length === 0) return null;
  const current = list.find((b) => key(b) === editing);
  return (
    <div className="dbg-bps-box">
      <p className="muted small dbg-bps">
        Breakpoints:{" "}
        {list.map((b, i) => (
          <span key={key(b)} className="dbg-bp-item">
            {i > 0 && ", "}
            {where(b, files)}
            {(b.condition || (b.hits ?? 1) > 1) && (
              <span className="dbg-bp-rule">
                {" "}
                ({[b.condition ? `when ${b.condition}` : "", (b.hits ?? 1) > 1 ? `from the ${ordinal(b.hits!)} time` : ""].filter(Boolean).join(", ")})
              </span>
            )}
            {onEdit && (
              <button className="link dbg-bp-edit" type="button" onClick={() => setEditing(editing === key(b) ? null : key(b))} aria-expanded={editing === key(b)} aria-label={`Edit the breakpoint at ${where(b, files)}`} title="Condition and hit count">
                ✎
              </button>
            )}
          </span>
        ))}{" "}
        <button className="link" type="button" onClick={onClear}>
          Clear all
        </button>
      </p>
      {problems && problems.size > 0 && (
        <ul className="small dbg-bp-problems">
          {[...problems].map(([k, msg]) => (
            <li key={k}>
              The condition at {k.replace(/^.*:/, "line ")} could not be evaluated ({msg}), so it stops every time.
            </li>
          ))}
        </ul>
      )}
      {current && onEdit && (
        <EditBreakpoint
          key={key(current)}
          bp={current}
          where={where(current, files)}
          onSave={(edit) => {
            onEdit(current, edit);
            setEditing(null);
          }}
          onCancel={() => setEditing(null)}
        />
      )}
    </div>
  );
}

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;

function EditBreakpoint({ bp, where: at, onSave, onCancel }: Readonly<{ bp: Breakpoint; where: string; onSave(edit: { condition?: string; hits?: number }): void; onCancel(): void }>) {
  const [condition, setCondition] = useState(bp.condition ?? "");
  const [hits, setHits] = useState(String(bp.hits ?? 1));
  const [problem, setProblem] = useState<string | null>(null);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const c = condition.trim();
    const n = Math.floor(Number(hits));
    if (c !== "") {
      const p = watchProblem(c);
      if (p) return setProblem(p);
    }
    if (!Number.isFinite(n) || n < 1 || n > 100000) return setProblem("The hit count is a whole number from 1 up.");
    onSave({ ...(c ? { condition: c } : {}), hits: n });
  };
  return (
    <form className="dbg-bp-form" onSubmit={submit} aria-label={`Breakpoint at ${at}`}>
      <label>
        Stop only when
        <input type="text" value={condition} onChange={(e) => (setCondition(e.target.value), setProblem(null))} placeholder="empty: always, e.g. i == 5" autoComplete="off" spellCheck={false} maxLength={200} aria-invalid={problem !== null} />
      </label>
      <label>
        Stop from time number
        <input type="number" min={1} max={100000} value={hits} onChange={(e) => (setHits(e.target.value), setProblem(null))} />
        on
      </label>
      <button className="btn" type="submit">
        Save
      </button>
      <button className="btn" type="button" onClick={onCancel}>
        Cancel
      </button>
      {problem && (
        <p className="small dbg-watch-problem" role="alert">
          {problem}
        </p>
      )}
    </form>
  );
}
