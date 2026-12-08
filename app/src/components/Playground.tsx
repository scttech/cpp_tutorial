import Editor from "@monaco-editor/react";
import type { OnMount } from "@monaco-editor/react";
import type * as Monaco from "monaco-editor";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import "../monaco";
import { withFriendly } from "../diagnostics/friendly";
import { explainReport } from "../diagnostics/runtimeReports";
import { activeTheme, usePrefs } from "../prefs/prefs";
import { runner, RunnerError } from "../runner";
import type { CompileDiagnostic, RunResult } from "../runner";
import { closePlayground, getPlayground, hasMain, playgroundFlags, TEMPLATE, updatePlayground, usePlayground } from "../state/playground";
import type { Checks, Standard } from "../state/playground";
import { DebugPanel, DEBUG_KEYS } from "../debugger/DebugPanel";
import type { DebugSession } from "../debugger/DebugPanel";
import { move, view } from "../debugger/trace";
import type { Action } from "../debugger/trace";
import { MONACO_THEME } from "./CodeEditor";
import { CopyButton } from "./CopyButton";

const SEVERITY = { error: 8, warning: 4, note: 2 } as const;
const MODEL_PATH = "playground/main.cpp";
const OWNER = "playground";

/** Plain text with `backticks` shown as code (friendly messages are not full markdown). */
const Inline = ({ text }: { text: string }) => <>{text.split("`").map((p, i) => (i % 2 ? <code key={i}>{p}</code> : p))}</>;

/** The keys of a keydown, as DEBUG_KEYS writes them ("F10", "Shift+F11"). */
const keyName = (e: { key: string; shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean }) =>
  e.ctrlKey || e.altKey || e.metaKey ? "" : (e.shiftKey ? "Shift+" : "") + e.key;

/** The scratch program: an editor, Run, the program's input, and its output. Nothing here is graded or recorded.
 *  With the Docker runner, Debug records the run line by line and opens the debugger: step forwards and backwards, with the
 *  call stack, the variables and the output at every step, and breakpoints set in the editor's margin. */
export default function Playground({ mode }: { mode: "drawer" | "page" }) {
  const s = usePlayground();
  const prefs = usePrefs();
  const [result, setResult] = useState<RunResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const runRef = useRef<() => void>(() => undefined);
  const sanitizers = runner.capabilities.has("sanitizers");
  const canDebug = runner.capabilities.has("debugger");
  const [busyMode, setBusyMode] = useState<"run" | "debug">("run");
  const [session, setSession] = useState<DebugSession | null>(null);
  const [step, setStep] = useState(0);
  const [frame, setFrame] = useState(0);
  const [breakpoints, setBreakpoints] = useState<number[]>([]);
  const bpRef = useRef<Monaco.editor.IEditorDecorationsCollection | null>(null);
  const lineRef = useRef<Monaco.editor.IEditorDecorationsCollection | null>(null);
  const debuggingKey = useRef<Monaco.editor.IContextKey<boolean> | null>(null);

  const run = async (mode: "run" | "debug" = "run") => {
    if (abortRef.current) return;
    const ctl = new AbortController();
    abortRef.current = ctl;
    setBusy(true);
    setBusyMode(mode);
    setError(null);
    setSession(null);
    try {
      const cur = getPlayground(); // the latest code, not the one captured by this render
      const res = await runner.run(
        {
          mode,
          userFiles: { "main.cpp": cur.code },
          testFiles: {},
          flags: playgroundFlags(cur, sanitizers, runner.id === "server"),
          stdin: cur.stdin,
          // the debugger (gdb) needs memory of its own besides the program's
          limits: mode === "debug" ? { wallMs: 10_000, memoryMb: 512 } : { wallMs: 10_000 },
        },
        ctl.signal,
      );
      setResult({ ...res, diagnostics: withFriendly(res.diagnostics) });
      if (mode === "debug" && res.compiled) {
        if (res.trace) startSession({ trace: res.trace, stdout: res.stdout, stderr: res.stderr });
        else setError("The debugger could not record this run. Press Run to see what the program does.");
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") setError("Run cancelled.");
      else setError(e instanceof RunnerError ? e.message : `Unexpected error: ${String(e)}`);
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  };
  runRef.current = () => void run();

  // ---- breakpoints: decorations in the glyph margin, so they move with the lines when the code is edited
  const readBreakpoints = () => [...new Set((bpRef.current?.getRanges() ?? []).map((r) => r.startLineNumber))].sort((a, b) => a - b);
  const setBreakpointLines = (lines: number[]) => {
    const monaco = monacoRef.current;
    if (!monaco || !bpRef.current) return;
    bpRef.current.set(
      lines.map((line) => ({
        range: new monaco.Range(line, 1, line, 1),
        options: {
          isWholeLine: true,
          glyphMarginClassName: "dbg-bp",
          glyphMarginHoverMessage: { value: "Breakpoint: Continue stops here. Click to remove." },
          stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
        },
      })),
    );
    setBreakpoints(readBreakpoints());
  };
  const toggleBreakpoint = (line: number) => {
    const now = readBreakpoints();
    setBreakpointLines(now.includes(line) ? now.filter((l) => l !== line) : [...now, line]);
  };
  const toggleRef = useRef(toggleBreakpoint);
  toggleRef.current = toggleBreakpoint;

  const onMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    bpRef.current = editor.createDecorationsCollection();
    lineRef.current = editor.createDecorationsCollection();
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runRef.current());
    // The debugger's keys inside the editor. Monaco has its own F8 (next problem), so these apply only while a recording is
    // open; outside the editor, the Playground's keydown handler takes them.
    debuggingKey.current = editor.createContextKey<boolean>("zthDebugging", false);
    for (const [k, action] of Object.entries(DEBUG_KEYS)) {
      const code = monaco.KeyCode[k.replace("Shift+", "") as "F8" | "F10" | "F11"];
      editor.addCommand((k.startsWith("Shift+") ? monaco.KeyMod.Shift : 0) | code, () => actRef.current(action), "zthDebugging");
    }
    if (canDebug) {
      editor.addCommand(monaco.KeyCode.F9, () => {
        const line = editor.getPosition()?.lineNumber;
        if (line) toggleRef.current(line);
      });
    }
    editor.onMouseDown((e) => {
      const t = e.target.type;
      if ((t === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN || t === monaco.editor.MouseTargetType.GUTTER_LINE_NUMBERS) && e.target.position) {
        toggleRef.current(e.target.position.lineNumber);
      }
    });
    editor.onDidChangeModelContent(() => setBreakpoints(readBreakpoints()));
    editor.focus();
  };

  // ---- the debugger
  const startSession = (next: DebugSession) => {
    const bps = new Set(readBreakpoints());
    const t = next.trace;
    // with breakpoints, the debugger opens at the first one; without, at the first line
    const firstLine = t.steps.length > 0 ? t.frames[t.steps[0]!.s[0]!]!.line : 0;
    setSession(next);
    setStep(bps.size > 0 && !bps.has(firstLine) ? move(t, 0, "continue", bps) : 0);
    setFrame(0);
  };
  const act = (action: Action) => {
    if (!session) return;
    setStep(move(session.trace, step, action, new Set(breakpoints)));
    setFrame(0);
  };
  const actRef = useRef(act);
  actRef.current = act;
  useEffect(() => debuggingKey.current?.set(session !== null), [session]);
  const stopDebugging = () => {
    setSession(null);
    editorRef.current?.focus();
  };

  // the current line (and the selected caller's line) in the editor
  useEffect(() => {
    const monaco = monacoRef.current;
    const editor = editorRef.current;
    if (!monaco || !editor || !lineRef.current) return;
    if (!session || session.trace.steps.length === 0) {
      lineRef.current.clear();
      return;
    }
    const v = view(session.trace, step, session);
    const crashed = step === session.trace.steps.length - 1 && session.trace.end.reason === "signal";
    const deco = (line: number, cls: string, glyph: string, hover: string) => ({
      range: new monaco.Range(line, 1, line, 1),
      options: { isWholeLine: true, className: cls, glyphMarginClassName: glyph, glyphMarginHoverMessage: { value: hover } },
    });
    const sel = Math.min(frame, v.stack.length - 1);
    const decos = [crashed ? deco(v.line, "dbg-line crash", "dbg-at crash", "The program crashed here") : deco(v.line, "dbg-line", "dbg-at", "The program is here")];
    if (sel > 0) decos.push(deco(v.stack[sel]!.line, "dbg-line caller", "dbg-at caller", `${v.stack[sel]!.fn} is here, waiting for the call to return`));
    lineRef.current.set(decos);
    editor.revealLineInCenterIfOutsideViewport(v.stack[sel]!.line);
  }, [session, step, frame]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const k = keyName(e);
    if (k === "F9" && canDebug) {
      const line = editorRef.current?.getPosition()?.lineNumber;
      if (line) toggleBreakpoint(line);
    } else if (session && k in DEBUG_KEYS) {
      act(DEBUG_KEYS[k]!);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  // compiler diagnostics as squiggles (under our own owner, so the lesson editor's markers never touch them)
  useEffect(() => {
    const monaco = monacoRef.current;
    const model = editorRef.current?.getModel();
    if (!monaco || !model) return;
    const markers = (result?.diagnostics ?? [])
      .filter((d) => d.line > 0 && d.severity !== "note" && d.file.endsWith("main.cpp"))
      .map((d) => ({
        severity: SEVERITY[d.severity],
        message: d.friendly ? `${d.friendly}\n\n${d.message}` : d.message,
        startLineNumber: d.line,
        startColumn: d.column,
        endLineNumber: d.line,
        endColumn: Math.max(d.column + 1, model.getLineMaxColumn(Math.min(d.line, model.getLineCount()))),
      }));
    monaco.editor.setModelMarkers(model, OWNER, markers);
  }, [result]);

  const jump = (d: CompileDiagnostic) => {
    const ed = editorRef.current;
    if (!ed || d.line <= 0) return;
    ed.revealLineInCenter(d.line);
    ed.setPosition({ lineNumber: d.line, column: Math.max(1, d.column) });
    ed.focus();
  };

  const reset = () => {
    if (s.code !== TEMPLATE && !confirm("Replace the program with the starter template? Your playground program will be lost.")) return;
    updatePlayground({ code: TEMPLATE });
    setResult(null);
  };

  const problems = result?.diagnostics.filter((d) => d.severity !== "note") ?? [];
  const why = result?.report ? explainReport(result.report) : null;

  return (
    <div className={`pg pg-${mode}${session ? " debugging" : ""}`} onKeyDown={onKeyDown}>
      <div className="pg-bar">
        <h2 className="pg-title">Playground</h2>
        <label className="pg-opt">
          <span className="sr">C++ standard</span>
          <select value={s.std} onChange={(e) => updatePlayground({ std: e.target.value as Standard })} aria-label="C++ standard" disabled={!!session}>
            <option value="c++17">C++17</option>
            <option value="c++20">C++20</option>
            <option value="c++23">C++23</option>
          </select>
        </label>
        <label className="pg-opt">
          <span className="sr">Run-time checks</span>
          <select value={sanitizers ? s.checks : "none"} onChange={(e) => updatePlayground({ checks: e.target.value as Checks })} aria-label="Run-time checks" disabled={!sanitizers || !!session} title={sanitizers ? "" : "Sanitizers need the Docker runner"}>
            <option value="none">No sanitizer</option>
            <option value="address">Memory + UB (ASan, UBSan)</option>
            <option value="thread">Threads (TSan)</option>
          </select>
        </label>
        <span className="spacer" />
        {busy && (
          <button className="btn" type="button" onClick={() => abortRef.current?.abort()}>
            Cancel
          </button>
        )}
        {!busy && session && (
          <>
            <button className="btn" type="button" onClick={() => void run("debug")} title="Record the run again (after changing the input, say)">
              Debug again
            </button>
            <button className="btn primary" type="button" onClick={stopDebugging}>
              ■ Stop debugging
            </button>
          </>
        )}
        {!busy && !session && (
          <>
            <button className="btn primary" type="button" onClick={() => void run()} title="Ctrl+Enter">
              ▶ Run
            </button>
            {canDebug && (
              <button className="btn" type="button" onClick={() => void run("debug")} title="Record the run line by line and step through it. Click left of a line number (or press F9) for a breakpoint.">
                ⏯ Debug
              </button>
            )}
          </>
        )}
        <CopyButton text={() => s.code} label="Copy the program" />
        <button className="btn" type="button" onClick={reset}>
          Reset
        </button>
        {mode === "drawer" ? (
          <>
            <Link className="btn" to="/playground" onClick={closePlayground}>
              Full page
            </Link>
            <button className="btn" type="button" onClick={closePlayground} aria-label="Close the playground">
              ✕
            </button>
          </>
        ) : (
          <Link className="btn" to="/">
            Back to the course
          </Link>
        )}
      </div>
      {!hasMain(s.code) && <p className="banner pg-note">This code has no <code>main()</code>, so it cannot run as it is. Add one to try it.</p>}
      <div className="pg-editor">
        <Editor
          height="100%"
          theme={MONACO_THEME[activeTheme()]}
          language="cpp"
          path={MODEL_PATH}
          value={s.code}
          onChange={(v) => v !== undefined && v !== s.code && updatePlayground({ code: v })}
          onMount={onMount}
          options={{
            readOnly: !!session,
            readOnlyMessage: { value: "Stop debugging to edit the program." },
            glyphMargin: canDebug,
            minimap: { enabled: false },
            fontSize: prefs.editorFont,
            wordWrap: prefs.wordWrap ? "on" : "off",
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 4,
            ariaLabel: `Playground code editor. Ctrl+Enter runs it.${canDebug ? " F9 sets or removes a breakpoint on the current line." : ""} Press Ctrl+M to make the Tab key move focus out of the editor.`,
            accessibilitySupport: "auto",
          }}
        />
      </div>
      <details className="stdin pg-stdin">
        <summary>Program input (stdin){s.stdin ? " ·  has input" : ""}</summary>
        <textarea value={s.stdin} onChange={(e) => updatePlayground({ stdin: e.target.value })} rows={3} aria-label="Program input (stdin)" readOnly={!!session} />
      </details>
      <section className="pg-out" aria-label="Output" tabIndex={0}>
        {busy && (
          <p className="muted" role="status">
            {busyMode === "debug" ? "Recording the run line by line…" : "Running…"}
          </p>
        )}
        {error && (
          <p className="banner error" role="alert">
            {error}
          </p>
        )}
        {!busy && !error && !result && (
          <p className="muted">
            Press Run (Ctrl+Enter). The output appears here.
            {canDebug && " Or press Debug to step through the program line by line, forwards and backwards, watching its variables. Click left of a line number for a breakpoint."}
          </p>
        )}
        {session && !busy && (
          <>
            {breakpoints.length > 0 && (
              <p className="muted small dbg-bps">
                Breakpoints: {breakpoints.map((l) => `line ${l}`).join(", ")}{" "}
                <button className="link" type="button" onClick={() => setBreakpointLines([])}>
                  Clear all
                </button>
              </p>
            )}
            <DebugPanel
              session={session}
              index={step}
              frame={frame}
              onMove={act}
              onIndex={(i) => {
                setStep(i);
                setFrame(0);
              }}
              onFrame={setFrame}
            />
          </>
        )}
        {result && !busy && !session && (
          <>
            <p className="muted small" role="status">
              {!result.compiled
                ? `It did not compile (${problems.filter((d) => d.severity === "error").length} error${problems.filter((d) => d.severity === "error").length === 1 ? "" : "s"}).`
                : result.timedOut
                  ? "Stopped by the time limit (an endless loop, or waiting for input?)."
                  : result.signal
                    ? `Ended by ${result.signal}.`
                    : `Exit code ${result.exitCode ?? "?"}.`}{" "}
              compile {result.timings.compileMs} ms · run {result.timings.runMs} ms
            </p>
            {problems.length > 0 && (
              <ul className="problems">
                {problems.map((d, i) => (
                  <li key={i}>
                    <button className={`prob ${d.severity}`} type="button" onClick={() => jump(d)}>
                      <span className="ico" aria-hidden="true">
                        {d.severity === "error" ? "✘" : "⚠"}
                      </span>
                      <span className="sr">{d.severity}: </span>
                      <code className="loc">{d.line > 0 ? `line ${d.line}:${d.column}` : d.file}</code>
                      <span className="ptext">{d.friendly ? <Inline text={d.friendly} /> : d.message}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {why && (
              <div className="banner error">
                <b>{why.title}</b> <Inline text={why.text} />
              </div>
            )}
            {result.compiled && (
              <>
                <h3 className="pg-h">stdout</h3>
                <pre className="console">{result.stdout || <span className="muted">(empty)</span>}</pre>
                {result.stderr.trim() !== "" && (
                  <>
                    <h3 className="pg-h">stderr</h3>
                    <pre className="console err">{result.stderr}</pre>
                  </>
                )}
              </>
            )}
            {!result.compiled && result.compileOutput.trim() && (
              <details className="raw">
                <summary>Compiler output</summary>
                <pre className="console err">{result.compileOutput}</pre>
              </details>
            )}
          </>
        )}
      </section>
    </div>
  );
}

