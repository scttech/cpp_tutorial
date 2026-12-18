import { useState } from "react";
import type { ReactNode } from "react";
import type { DebugValue } from "../runner/types";
import { describeEnd, describeTestEnd, view, withoutProtocol } from "./trace";
import type { Action, StepView, VarView } from "./trace";
import type { DebugSession } from "./useDebugger";
import { GdbConsole, LiveBar } from "./LiveBar";
import type { LiveUi } from "./useLiveDebugger";
import { memoryAt } from "./memory";
import { MemoryView } from "./MemoryView";
import { MAX_WATCHES, stepOfChange, watchViews } from "./watch";
import type { PrintEntry, WatchView } from "./watch";

interface Props {
  session: DebugSession;
  index: number;
  /** The selected frame of the call stack (0 = the newest). */
  frame: number;
  onMove: (action: Action) => void;
  onIndex: (index: number) => void;
  onFrame: (frame: number) => void;
  /** Name the file with each line (a lesson with several files). */
  showFiles?: boolean;
  /** The expressions watched: given with a new list (adding one records the run again, so it can take a moment). Without it
   *  the panel has no watch section. */
  onWatches?: (list: string[]) => void;
  /** Why an expression typed in the watch box cannot be added, or undefined; the list it would make is passed on by onWatches. */
  addWatch?: (expr: string) => { list: string[] } | { problem: string };
  /** The memory view's switch: switching it on records the run again with addresses and bytes. Without it, no memory view. */
  memory?: { on: boolean; onToggle: (on: boolean) => void };
  /** The print box: expressions evaluated once, at the step they were asked for. onPrint returns why an expression cannot be
   *  printed, or undefined (the answer arrives in `prints`, after the run is recorded again if it was not watched). */
  prints?: PrintEntry[];
  onPrint?: (expr: string) => string | undefined;
  onClearPrints?: () => void;
  /** A live session: its controls replace the recording's, and the panel shows the latest stop (there is no stepping back). */
  live?: LiveUi;
}

interface Control {
  action: Action;
  label: string;
  icon: string;
  keys?: string;
  forward: boolean;
}

// Backwards on the left, forwards on the right.
/** Asks for the text form of a symbol such as ⏩, not a coloured emoji. */
const TEXT_FORM = String.fromCodePoint(0xfe0e);
const CONTROLS: Control[] = [
  { action: "start", label: "Back to the start", icon: "⏮" + TEXT_FORM, forward: false },
  { action: "backContinue", label: "Back to the previous breakpoint", icon: "⏪" + TEXT_FORM, keys: "Shift+F8", forward: false },
  { action: "backOut", label: "Back out to the caller", icon: "⤒", forward: false },
  { action: "backOver", label: "Step back over", icon: "↶", forward: false },
  { action: "back", label: "Step back", icon: "◂", forward: false },
  { action: "into", label: "Step into", icon: "▸", keys: "F11", forward: true },
  { action: "over", label: "Step over", icon: "↷", keys: "F10", forward: true },
  { action: "out", label: "Step out", icon: "⤓", keys: "Shift+F11", forward: true },
  { action: "continue", label: "Continue to the next breakpoint", icon: "⏩" + TEXT_FORM, keys: "F8", forward: true },
  { action: "end", label: "To the end", icon: "⏭" + TEXT_FORM, forward: true },
];

export function DebugPanel({ session, index, frame, onMove, onIndex, onFrame, showFiles = false, onWatches, addWatch, memory, prints, onPrint, onClearPrints, live }: Readonly<Props>) {
  const { trace, test } = session;
  const last = trace.steps.length - 1;
  const ending = (steps: number) => (test ? describeTestEnd(trace.end, steps, test.result, session.stdout) : describeEnd(trace.end, steps));
  // what is expanded stays expanded from step to step: keyed by frame (function and depth) and the path of names
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  if (last < 0) {
    const e = ending(0);
    return (
      <>
        {test && <TestTitle name={test.name} />}
        <p className={`banner ${e.problem ? "error" : ""}`} role="alert">
          Nothing was recorded: {test ? "the test never ran any of your code (it may only check your files' text)." : "the program ended before its first line of code ran."} {e.text}
        </p>
      </>
    );
  }

  const v = view(trace, index, session);
  const sel = Math.min(frame, v.stack.length - 1);
  const selected = v.stack[sel]!;
  const depth = trace.steps[index]!.d - sel;
  const end = ending(trace.steps.length);
  const limited = trace.end.reason === "steps" || trace.end.reason === "size" || trace.end.reason === "time";

  return (
    <div className="dbg">
      {test && <TestTitle name={test.name} />}
      {live ? (
        <LiveBar live={live} />
      ) : (
        <>
          <div className="dbg-bar" role="toolbar" aria-label="Debugger">
            {CONTROLS.map((c) => {
              const disabled = c.forward ? index >= last : index <= 0;
              return (
                <button
                  key={c.action}
                  className="btn dbg-btn"
                  type="button"
                  onClick={() => onMove(c.action)}
                  disabled={disabled}
                  aria-label={c.label}
                  title={c.keys ? `${c.label} (${c.keys})` : c.label}
                  data-action={c.action}
                >
                  <span aria-hidden="true">{c.icon}</span>
                </button>
              );
            })}
            <label className="dbg-slider">
              <span className="sr">Step</span>
              <input type="range" min={0} max={last} value={index} onChange={(e) => onIndex(Number(e.target.value))} aria-valuetext={`Step ${index + 1} of ${last + 1}, line ${v.line}`} />
            </label>
            <span className="dbg-count" aria-hidden="true">
              Step {index + 1} of {last + 1}
            </span>
          </div>
          <p className="sr" role="status">
            Step {index + 1} of {last + 1}: {showFiles ? `${v.file} ` : ""}line {v.line} in {v.stack[0]!.fn}.
          </p>
          {index === last && (
            <p className={`banner ${end.problem ? "error" : ""} dbg-end`} data-end={trace.end.reason}>
              {end.text}
            </p>
          )}
          {!live && index !== last && limited && (
            <p className="muted small dbg-limit">Recorded: {trace.steps.length.toLocaleString()} steps. {end.text}</p>
          )}
        </>
      )}
      {memory && (
        <label className="dbg-memory-toggle">
          <input type="checkbox" checked={memory.on} onChange={(e) => memory.onToggle(e.target.checked)} /> Memory view <span className="muted small">(addresses, bytes and pointers)</span>
        </label>
      )}
      <div className="dbg-panes">
        <div className="dbg-col">
        <section className="dbg-pane" aria-labelledby="dbg-stack-h">
          <h3 className="pg-h" id="dbg-stack-h">
            Call stack
          </h3>
          <ol className="dbg-stack">
            {v.stack.map((f, k) => (
              <li key={`${v.stack.length - k}:${f.fn}`}>
                <button className={`dbg-frame${k === sel ? " on" : ""}`} type="button" onClick={() => onFrame(k)} aria-current={k === sel ? "true" : undefined}>
                  <span className="fn">{f.fn}</span> <span className="muted">{showFiles ? `${f.file}:${f.line}` : `line ${f.line}`}</span>
                </button>
              </li>
            ))}
            {v.hiddenFrames > 0 && <li className="muted small">… and {v.hiddenFrames} older calls (not recorded)</li>}
            {test && <li className="muted small">called from the test (its code is hidden)</li>}
          </ol>
        </section>
        {onWatches && addWatch && (
          <WatchPane
            watches={watchViews(trace, index).slice(0, (trace.watches ?? []).length - (session.hiddenWatches ?? 0))}
            names={(trace.watches ?? []).slice(0, (trace.watches ?? []).length - (session.hiddenWatches ?? 0))}
            open={open}
            toggle={toggle}
            onWatches={onWatches}
            addWatch={addWatch}
            onGo={(n, dir) => {
              const to = stepOfChange(trace, index, n, dir);
              if (to !== null) onIndex(to);
            }}
            canGo={(n, dir) => stepOfChange(trace, index, n, dir) !== null}
            live={live !== undefined}
          />
        )}
        {onPrint && prints && <PrintPane prints={prints} open={open} toggle={toggle} onPrint={onPrint} onClear={onClearPrints} onWatch={onWatches && addWatch ? (expr) => { const r = addWatch(expr); if ("list" in r) onWatches(r.list); } : undefined} />}
        </div>
        <section className="dbg-pane dbg-vars" aria-labelledby="dbg-vars-h">
          <h3 className="pg-h" id="dbg-vars-h">
            Variables <span className="muted">in {selected.fn}</span>
          </h3>
          <Vars vars={selected.vars} scope={`${depth}:${selected.fn}`} open={open} toggle={toggle} />
          {v.globals.length > 0 && (
            <>
              <h3 className="pg-h">Globals</h3>
              <Vars vars={v.globals} scope="globals" open={open} toggle={toggle} />
            </>
          )}
        </section>
        <Output view={v} test={!!test} />
      </div>
      {live?.phase === "paused" && <GdbConsole live={live} />}
      {memory?.on &&
        (trace.memory ? <MemoryView model={memoryAt(trace, index, sel)} /> : <p className="muted small">Recording the run again with addresses and bytes…</p>)}
    </div>
  );
}

interface WatchPaneProps {
  watches: WatchView[];
  /** The expressions in the recording (what was asked for when it was made). */
  names: string[];
  open: ReadonlySet<string>;
  toggle: (key: string) => void;
  onWatches: (list: string[]) => void;
  addWatch: (expr: string) => { list: string[] } | { problem: string };
  onGo: (n: number, dir: 1 | -1) => void;
  canGo: (n: number, dir: 1 | -1) => boolean;
  /** A live session has no steps to go back or forward to: only removing a watch. */
  live?: boolean;
}

function WatchPane({ watches, names, open, toggle, onWatches, addWatch, onGo, canGo, live = false }: Readonly<WatchPaneProps>) {
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = addWatch(text);
    if ("problem" in r) return setProblem(r.problem);
    setProblem(null);
    setText("");
    onWatches(r.list);
  };
  return (
    <section className="dbg-pane dbg-watch" aria-labelledby="dbg-watch-h">
      <h3 className="pg-h" id="dbg-watch-h">
        Watch <span className="muted">{names.length}/{MAX_WATCHES}</span>
      </h3>
      <form className="dbg-watch-form" onSubmit={submit}>
        <input
          className="dbg-watch-input"
          type="text"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setProblem(null);
          }}
          placeholder="n, v.size(), arr[i] * 2, *p"
          aria-label="Add a watch expression"
          aria-invalid={problem !== null}
          aria-describedby={problem ? "dbg-watch-problem" : undefined}
          autoComplete="off"
          spellCheck={false}
          maxLength={200}
        />
        <button className="btn" type="submit" disabled={text.trim() === ""}>
          Watch
        </button>
      </form>
      {problem && (
        <p className="small dbg-watch-problem" id="dbg-watch-problem" role="alert">
          {problem}
        </p>
      )}
      {names.length === 0 && !problem && <p className="muted small">{live ? "A watched expression is evaluated every time the program stops." : "A watched expression is evaluated at every step, so you can follow it forwards and backwards."}</p>}
      <ul className="dbg-tree">
        {watches.map((w, n) => (
          <Item
            key={w.expr}
            name={w.expr}
            type={w.type || undefined}
            value={w.value}
            path={`watch/${w.expr}`}
            open={open}
            toggle={toggle}
            mark={w.changed ? "changed" : null}
            error={w.error}
            actions={
              <span className="dbg-watch-acts">
                {!live && <button className="btn dbg-mini" type="button" onClick={() => onGo(n, -1)} disabled={!canGo(n, -1)} aria-label={`Go to where ${w.expr} last changed`} title="Where it last changed">
                  ◂
                </button>}
                {!live && <button className="btn dbg-mini" type="button" onClick={() => onGo(n, 1)} disabled={!canGo(n, 1)} aria-label={`Run until ${w.expr} changes`} title="Run until it changes">
                  ▸
                </button>}
                <button className="btn dbg-mini" type="button" onClick={() => onWatches(names.filter((_, k) => k !== n))} aria-label={`Stop watching ${w.expr}`} title="Stop watching">
                  ✕
                </button>
              </span>
            }
          />
        ))}
      </ul>
    </section>
  );
}

interface PrintPaneProps {
  prints: PrintEntry[];
  open: ReadonlySet<string>;
  toggle: (key: string) => void;
  onPrint: (expr: string) => string | undefined;
  onClear?: () => void;
  onWatch?: (expr: string) => void;
}

/** Print an expression once, at the step the debugger is at. What it printed stays below, with the step it was asked at. */
function PrintPane({ prints, open, toggle, onPrint, onClear, onWatch }: Readonly<PrintPaneProps>) {
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const p = onPrint(text);
    if (p) return setProblem(p);
    setProblem(null);
    setText("");
  };
  return (
    <section className="dbg-pane dbg-print" aria-labelledby="dbg-print-h">
      <h3 className="pg-h" id="dbg-print-h">
        Print
        {prints.length > 0 && onClear && (
          <>
            {" "}
            <button className="link small" type="button" onClick={onClear}>
              Clear
            </button>
          </>
        )}
      </h3>
      <form className="dbg-watch-form" onSubmit={submit}>
        <input
          className="dbg-watch-input"
          type="text"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setProblem(null);
          }}
          placeholder="n * 2, v[1], *p"
          aria-label="Print an expression"
          aria-invalid={problem !== null}
          aria-describedby={problem ? "dbg-print-problem" : undefined}
          autoComplete="off"
          spellCheck={false}
          maxLength={200}
        />
        <button className="btn" type="submit" disabled={text.trim() === ""}>
          Print
        </button>
      </form>
      {problem && (
        <p className="small dbg-watch-problem" id="dbg-print-problem" role="alert">
          {problem}
        </p>
      )}
      {prints.length === 0 && !problem && <p className="muted small">Evaluates an expression once, here, at this step. To follow one as you step, watch it.</p>}
      <ul className="dbg-tree">
        {prints.map((p) => (
          <Item
            key={p.id}
            name={p.expr}
            type={p.type || undefined}
            value={p.value}
            path={`print/${p.id}`}
            open={open}
            toggle={toggle}
            error={p.error}
            actions={
              <span className="dbg-print-at muted small">
                {" "}
                step {p.step}, {p.place}
                {onWatch && !p.error && (
                  <button className="link small" type="button" onClick={() => onWatch(p.expr)} aria-label={`Watch ${p.expr}`}>
                    {" "}
                    Watch
                  </button>
                )}
              </span>
            }
          />
        ))}
      </ul>
    </section>
  );
}

function TestTitle({ name }: Readonly<{ name: string }>) {
  return (
    <p className="dbg-test">
      Debugging the test <q>{name}</q>
    </p>
  );
}

function Output({ view: v, test }: Readonly<{ view: StepView; test: boolean }>) {
  const stdout = test ? withoutProtocol(v.stdout) : v.stdout;
  return (
    <section className="dbg-pane" aria-labelledby="dbg-out-h">
      <h3 className="pg-h" id="dbg-out-h">
        Output so far
      </h3>
      <pre className="console dbg-console" data-stream="stdout">
        {stdout || <span className="muted">(nothing yet{test ? "; when a test runs your main(), the test catches what it prints" : ""})</span>}
      </pre>
      {v.stderr !== "" && (
        <>
          <h3 className="pg-h">stderr</h3>
          <pre className="console err dbg-console" data-stream="stderr">
            {v.stderr}
          </pre>
        </>
      )}
    </section>
  );
}

interface VarsProps {
  vars: VarView[] | null;
  scope: string;
  open: ReadonlySet<string>;
  toggle: (key: string) => void;
}

function Vars({ vars, scope, open, toggle }: Readonly<VarsProps>) {
  if (vars === null) return <p className="muted small">Not recorded for a call this deep.</p>;
  if (vars.length === 0) return <p className="muted small">None yet.</p>;
  return (
    <ul className="dbg-tree">
      {vars.map((x) => (
        <Item key={x.name} name={x.name} type={x.type} value={x.value} path={`${scope}/${x.name}`} open={open} toggle={toggle} mark={markOf(x)} />
      ))}
    </ul>
  );
}

function markOf(x: VarView): "new" | "changed" | null {
  if (x.isNew) return "new";
  return x.changed ? "changed" : null;
}

interface ItemProps {
  name: string;
  type?: string;
  value: DebugValue;
  path: string;
  open: ReadonlySet<string>;
  toggle: (key: string) => void;
  mark?: "new" | "changed" | null;
  /** The value is a debugger message, not a value (a watch that cannot be evaluated here). */
  error?: boolean;
  /** Buttons after the value (a watch's). */
  actions?: ReactNode;
}

function Item({ name, type, value, path, open, toggle, mark, error = false, actions }: Readonly<ItemProps>) {
  const kids = value.c ?? [];
  const expanded = kids.length > 0 && open.has(path);
  const label = (
    <>
      <span className="name">{name}</span>
      {type && <span className="type"> {type}</span>}
      <span className="eq"> = </span>
      <span className={error ? "val muted" : "val"}>{value.v}</span>
      {mark && <span className={`dbg-mark ${mark}`}>{mark === "new" ? " new" : " changed"}</span>}
    </>
  );
  return (
    <li className={mark ? `dbg-${mark}` : undefined}>
      {kids.length > 0 ? (
        <button className="dbg-toggle" type="button" aria-expanded={expanded} onClick={() => toggle(path)}>
          <span className="caret" aria-hidden="true">
            {expanded ? "▾" : "▸"}
          </span>
          {label}
        </button>
      ) : (
        <span className="dbg-leaf">{label}</span>
      )}
      {actions}
      {expanded && (
        <ul>
          {kids.map(([child, cv]) => (
            <Item key={child} name={child === "*" ? `*${name}` : child} value={cv} path={`${path}/${child}`} open={open} toggle={toggle} />
          ))}
          {value.more !== undefined && <li className="muted small">… {value.more.toLocaleString()} more not shown</li>}
        </ul>
      )}
    </li>
  );
}
