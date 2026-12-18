import { useState } from "react";
import type { LiveUi } from "./useLiveDebugger";

// The controls of a live session, in place of the recording's: step, continue, pause and stop, the program's input, and gdb's console.

const TEXT_FORM = String.fromCodePoint(0xfe0e);
const BUTTONS = [
  { command: "step", label: "Step into", icon: "▸", keys: "F11" },
  { command: "next", label: "Step over", icon: "↷", keys: "F10" },
  { command: "finish", label: "Step out", icon: "⤓", keys: "Shift+F11" },
  { command: "continue", label: "Continue to the next breakpoint", icon: "⏩" + TEXT_FORM, keys: "F8" },
] as const;

export function LiveBar({ live }: Readonly<{ live: LiveUi }>) {
  const paused = live.phase === "paused";
  const running = live.phase === "running";
  const over = live.phase === "ended";
  return (
    <div className="dbg-live" data-phase={live.phase}>
      <div className="dbg-bar" role="toolbar" aria-label="Live debugger">
        {BUTTONS.map((b) => (
          <button key={b.command} className="btn dbg-btn" type="button" onClick={() => live.onResume(b.command)} disabled={!paused} aria-label={b.label} title={`${b.label} (${b.keys})`} data-action={b.command}>
            <span aria-hidden="true">{b.icon}</span>
          </button>
        ))}
        <button className="btn dbg-btn" type="button" onClick={live.onPause} disabled={!running} aria-label="Pause the program" title="Pause the program" data-action="pause">
          <span aria-hidden="true">⏸{TEXT_FORM}</span>
        </button>
        <span className="dbg-live-badge" aria-hidden="true">
          LIVE
        </span>
      </div>
      <p className="dbg-live-status" role="status" data-testid="live-status">
        {live.status}
      </p>
      {live.banners.map((b, i) => (
        <p key={`${i}:${b.text}`} className={`banner ${b.problem ? "error" : ""} dbg-end`} role={b.problem ? "alert" : undefined}>
          {b.text}
        </p>
      ))}
      {live.note && (
        <pre className="console dbg-note" aria-label="What changed">
          {live.note}
        </pre>
      )}
      {!over && <LineForm label="Send input to the running program" placeholder="text for the program to read (Enter sends it)" button="Send" disabled={live.phase === "starting"} onSubmit={(t) => live.onInput(t + "\n")} extra={<button className="btn" type="button" onClick={live.onEof} disabled={live.phase === "starting"} title="Like Ctrl+D: the program's reading stops getting input">End of input</button>} id="live-input" />}
    </div>
  );
}

interface LineFormProps {
  label: string;
  placeholder: string;
  button: string;
  disabled?: boolean;
  /** Returns why the line was refused, or undefined when it was taken. */
  onSubmit(text: string): string | undefined | void;
  extra?: React.ReactNode;
  id: string;
}

function LineForm({ label, placeholder, button, disabled, onSubmit, extra, id }: Readonly<LineFormProps>) {
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <form
      className="dbg-line-form"
      onSubmit={(e) => {
        e.preventDefault();
        const p = onSubmit(text);
        if (p) return setProblem(p);
        setProblem(null);
        setText("");
      }}
    >
      <div className="dbg-watch-form">
        <input
          className="dbg-watch-input"
          id={id}
          type="text"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setProblem(null);
          }}
          placeholder={placeholder}
          aria-label={label}
          aria-invalid={problem !== null}
          aria-describedby={problem ? `${id}-problem` : undefined}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
        />
        <button className="btn" type="submit" disabled={disabled || (button !== "Send" && text.trim() === "")}>
          {button}
        </button>
        {extra}
      </div>
      {problem && (
        <p className="small dbg-watch-problem" id={`${id}-problem`} role="alert">
          {problem}
        </p>
      )}
    </form>
  );
}

/** gdb's own console, limited to commands that look at the program. */
export function GdbConsole({ live }: Readonly<{ live: LiveUi }>) {
  return (
    <section className="dbg-console-box" aria-labelledby="live-console-h">
      <h3 className="pg-h" id="live-console-h">
        Console <span className="muted small">(gdb: print, ptype, x, bt, up, down, info locals, watch)</span>
      </h3>
      <LineForm label="Console command" placeholder="print v[1], x/4dw &n, bt, info locals" button="Run" onSubmit={live.onConsole} id="live-console" />
      <ul className="dbg-console-log" aria-live="polite">
        {live.console.map((c) => (
          <li key={c.id} data-console={c.id}>
            <code className="dbg-console-ask">&gt; {c.text}</code>
            {c.reply !== undefined && <pre className={`console dbg-console-reply${c.ok === false ? " err" : ""}`}>{c.reply.replace(/\n$/, "")}</pre>}
          </li>
        ))}
      </ul>
    </section>
  );
}
