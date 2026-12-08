import { useState } from "react";
import type { DebugTrace, DebugValue } from "../runner/types";
import { describeEnd, view } from "./trace";
import type { Action, StepView, VarView } from "./trace";

export interface DebugSession {
  trace: DebugTrace;
  stdout: string;
  stderr: string;
}

interface Props {
  session: DebugSession;
  index: number;
  /** The selected frame of the call stack (0 = the newest). */
  frame: number;
  onMove: (action: Action) => void;
  onIndex: (index: number) => void;
  onFrame: (frame: number) => void;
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

/** The keys the debugger answers to while a recording is open (handled by the Playground). */
export const DEBUG_KEYS: Record<string, Action> = { F8: "continue", "Shift+F8": "backContinue", F10: "over", F11: "into", "Shift+F11": "out" };

export function DebugPanel({ session, index, frame, onMove, onIndex, onFrame }: Readonly<Props>) {
  const { trace } = session;
  const last = trace.steps.length - 1;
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
    return (
      <p className="banner error" role="alert">
        Nothing was recorded: the program ended before its first line of code ran. {describeEnd(trace.end, 0).text}
      </p>
    );
  }

  const v = view(trace, index, session);
  const sel = Math.min(frame, v.stack.length - 1);
  const selected = v.stack[sel]!;
  const depth = trace.steps[index]!.d - sel;
  const end = describeEnd(trace.end, trace.steps.length);
  const limited = trace.end.reason === "steps" || trace.end.reason === "size" || trace.end.reason === "time";

  return (
    <div className="dbg">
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
        Step {index + 1} of {last + 1}: line {v.line} in {v.stack[0]!.fn}.
      </p>
      {index === last && (
        <p className={`banner ${end.problem ? "error" : ""} dbg-end`} data-end={trace.end.reason}>
          {end.text}
        </p>
      )}
      {index !== last && limited && (
        <p className="muted small dbg-limit">Recorded: {trace.steps.length.toLocaleString()} steps. {end.text}</p>
      )}
      <div className="dbg-panes">
        <section className="dbg-pane" aria-labelledby="dbg-stack-h">
          <h3 className="pg-h" id="dbg-stack-h">
            Call stack
          </h3>
          <ol className="dbg-stack">
            {v.stack.map((f, k) => (
              <li key={`${v.stack.length - k}:${f.fn}`}>
                <button className={`dbg-frame${k === sel ? " on" : ""}`} type="button" onClick={() => onFrame(k)} aria-current={k === sel ? "true" : undefined}>
                  <span className="fn">{f.fn}</span> <span className="muted">line {f.line}</span>
                </button>
              </li>
            ))}
            {v.hiddenFrames > 0 && <li className="muted small">… and {v.hiddenFrames} older calls (not recorded)</li>}
          </ol>
        </section>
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
        <Output view={v} />
      </div>
    </div>
  );
}

function Output({ view: v }: Readonly<{ view: StepView }>) {
  return (
    <section className="dbg-pane" aria-labelledby="dbg-out-h">
      <h3 className="pg-h" id="dbg-out-h">
        Output so far
      </h3>
      <pre className="console dbg-console" data-stream="stdout">
        {v.stdout || <span className="muted">(nothing yet)</span>}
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
}

function Item({ name, type, value, path, open, toggle, mark }: Readonly<ItemProps>) {
  const kids = value.c ?? [];
  const expanded = kids.length > 0 && open.has(path);
  const label = (
    <>
      <span className="name">{name}</span>
      {type && <span className="type"> {type}</span>}
      <span className="eq"> = </span>
      <span className="val">{value.v}</span>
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
