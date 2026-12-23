import Editor from "@monaco-editor/react";
import type { OnMount } from "@monaco-editor/react";
import type * as Monaco from "monaco-editor";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import "../monaco";
import { withFriendly } from "../diagnostics/friendly";
import { explainReport } from "../diagnostics/runtimeReports";
import { activeTheme, usePrefs } from "../prefs/prefs";
import { styleOf } from "../format/styles";
import { attachStyleHints } from "../format/hints";
import type { StyleHints } from "../format/hints";
import { runner, RunnerError } from "../runner";
import type { CompileDiagnostic, RunResult } from "../runner";
import { closePlayground, getPlayground, hasMain, playgroundFlags, TEMPLATE, updatePlayground, usePlayground } from "../state/playground";
import type { Checks, Standard } from "../state/playground";
import { DebugPanel } from "../debugger/DebugPanel";
import { conditionProblems } from "../debugger/trace";
import { useDebugger } from "../debugger/useDebugger";
import { useLiveDebugger } from "../debugger/useLiveDebugger";
import type { Action } from "../debugger/trace";
import type { Breakpoint } from "../debugger/useDebugger";
import { useMemoryPref } from "../debugger/useMemoryPref";
import { useWatches } from "../debugger/useWatches";
import { MAX_WATCHES, printFromTrace, watchProblem } from "../debugger/watch";
import type { PrintEntry } from "../debugger/watch";
import { MONACO_THEME } from "./CodeEditor";
import { CopyButton } from "./CopyButton";
import { Breakpoints } from "../debugger/Breakpoints";
import { setSafetyMarkers } from "../safety/markers";
import { SafetyPanel } from "../safety/SafetyPanel";
import { useSafety } from "../safety/useSafety";

const SEVERITY = { error: 8, warning: 4, note: 2 } as const;
const MODEL_PATH = "playground/main.cpp";
const OWNER = "playground";

/** Plain text with `backticks` shown as code (friendly messages are not full markdown). */
const Inline = ({ text }: { text: string }) => <>{text.split("`").map((p, i) => (i % 2 ? <code key={i}>{p}</code> : p))}</>;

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
  const liveAct = useRef<(a: Action) => boolean>(() => false);
  const dbg = useDebugger({
    enabled: canDebug,
    fileOf: (model) => (model.uri.path.endsWith(MODEL_PATH) ? "main.cpp" : null),
    modelOf: (monaco) => monaco.editor.getModel(monaco.Uri.parse(MODEL_PATH)),
    shownFile: "main.cpp",
    intercept: (a) => liveAct.current(a),
  });
  const session = dbg.session;
  const watches = useWatches();
  const live = useLiveDebugger(dbg, liveAct, watches.list);
  const memory = useMemoryPref();
  const safetyFiles = useMemo(() => ({ "main.cpp": s.code }), [s.code]);
  const safety = useSafety(safetyFiles, useMemo(() => [`-std=${s.std}`], [s.std]));
  const [prints, setPrints] = useState<PrintEntry[]>([]);
  const printId = useRef(0);

  /** `again`: record the same run with these watches, and open it at this step. */
  const run = async (mode: "run" | "debug" = "run", again?: { watches?: string[]; at: number; memory?: boolean; print?: string }) => {
    if (abortRef.current) return;
    const ctl = new AbortController();
    abortRef.current = ctl;
    setBusy(true);
    setBusyMode(mode);
    setError(null);
    dbg.stop();
    if (!again) setPrints([]);
    // an expression to print once is recorded as one more watch, which the panel does not list
    const base = again?.watches ?? watches.list;
    const toWatch = again?.print && !base.includes(again.print) ? [...base, again.print] : base;
    try {
      const cur = getPlayground(); // the latest code, not the one captured by this render
      const res = await runner.run(
        {
          mode,
          userFiles: { "main.cpp": cur.code },
          testFiles: {},
          flags: playgroundFlags(cur, sanitizers, runner.id === "server"),
          stdin: cur.stdin,
          ...(mode === "debug" && toWatch.length > 0 ? { watches: toWatch } : {}),
          ...(mode === "debug" && dbg.conditions().length > 0 ? { conditions: dbg.conditions() } : {}),
          ...(mode === "debug" && (again?.memory ?? memory.on) ? { memory: true } : {}),
          // the debugger (gdb) needs memory of its own besides the program's
          limits: mode === "debug" ? { wallMs: 10_000, memoryMb: 512 } : { wallMs: 10_000 },
        },
        ctl.signal,
      );
      setResult({ ...res, diagnostics: withFriendly(res.diagnostics) });
      if (mode === "debug" && res.compiled) {
        if (res.trace) {
          dbg.start({ trace: res.trace, stdout: res.stdout, stderr: res.stderr, ...(toWatch.length > base.length ? { hiddenWatches: toWatch.length - base.length } : {}) }, again?.at);
          const printed = again?.print ? printFromTrace(res.trace, Math.min(again.at, res.trace.steps.length - 1), again.print, ++printId.current) : null;
          if (printed) setPrints((p) => [printed, ...p].slice(0, 20));
        }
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
  /** Print an expression once, at this step: from the recording when it was watched, else by recording the run again with it. */
  const printExpr = (expr: string): string | undefined => {
    const e = expr.trim();
    const problem = watchProblem(e);
    if (problem) return problem;
    if (!session) return "Start debugging first.";
    const now = printFromTrace(session.trace, dbg.step, e, ++printId.current);
    if (now) return void setPrints((p) => [now, ...p].slice(0, 20));
    if (watches.list.length >= MAX_WATCHES) return `Stop watching something first: the debugger evaluates at most ${MAX_WATCHES} expressions at every step.`;
    void run("debug", { at: dbg.step, print: e });
    return undefined;
  };
  /** A breakpoint's condition or hit count was edited: a new condition needs the run recorded again, at the same step. */
  const editBreakpoint = (b: Breakpoint, edit: { condition?: string; hits?: number }) => {
    if (dbg.editBreakpoint(b.file, b.line, edit) && session && !live.active) void run("debug", { watches: watches.list, at: dbg.step });
  };

  /** Live debugging: the program runs under gdb on the runner, and these buttons (and F8, F10, F11) move it. */
  const goLive = () => {
    const cur = getPlayground();
    setResult(null);
    setError(null);
    live.begin({ files: { "main.cpp": cur.code }, flags: playgroundFlags(cur, sanitizers, runner.id === "server"), input: cur.stdin });
  };

  const onMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runRef.current());
    dbg.attach(editor, monaco);
    hintsRef.current = attachStyleHints(editor, monaco, () => true);
    editor.focus();
  };
  const hintsRef = useRef<StyleHints | null>(null);
  useEffect(() => () => hintsRef.current?.dispose(), []);
  // while a debug recording or live session holds the editor read-only, no hints
  useEffect(() => hintsRef.current?.refresh(), [session, live.active]);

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

  // safety findings as squiggles, under their own owner
  useEffect(() => {
    const monaco = monacoRef.current;
    const model = editorRef.current?.getModel();
    if (monaco && model) setSafetyMarkers(monaco, model, "main.cpp", safety.pref.on ? safety.findings : []);
  }, [safety.findings, safety.pref.on]);

  const jumpTo = (line: number, column: number) => {
    const ed = editorRef.current;
    if (!ed) return;
    ed.revealLineInCenter(line);
    ed.setPosition({ lineNumber: line, column: Math.max(1, column) });
    ed.focus();
  };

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
    <div className={`pg pg-${mode}${session || live.active ? " debugging" : ""}`} onKeyDown={dbg.onKeyDown}>
      <div className="pg-bar">
        <h2 className="pg-title">Playground</h2>
        <label className="pg-opt">
          <span className="sr">C++ standard</span>
          <select value={s.std} onChange={(e) => updatePlayground({ std: e.target.value as Standard })} aria-label="C++ standard" disabled={!!session || live.active}>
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
        {live.active && (
          <button className="btn primary" type="button" onClick={live.end} title="End the live session and remove its container">
            ■ Stop live debugging
          </button>
        )}
        {!busy && session && !live.active && (
          <>
            <button className="btn" type="button" onClick={() => void run("debug")} title="Record the run again (after changing the input, say)">
              Debug again
            </button>
            <button className="btn primary" type="button" onClick={dbg.stop}>
              ■ Stop debugging
            </button>
          </>
        )}
        {!busy && !session && !live.active && (
          <>
            <button className="btn primary" type="button" onClick={() => void run()} title="Ctrl+Enter">
              ▶ Run
            </button>
            <button className="btn" type="button" onClick={() => void editorRef.current?.getAction("editor.action.formatDocument")?.run()} title="Format the program in your chosen style (Settings > Code style). Shift+Alt+F">
              Format
            </button>
            {canDebug && (
              <button className="btn" type="button" onClick={() => void run("debug")} title="Record the run line by line and step through it. Click left of a line number (or press F9) for a breakpoint.">
                ⏯ Debug
              </button>
            )}
            {canDebug && live.available && (
              <button className="btn" type="button" onClick={goLive} title="Run the program for real under gdb and step it yourself: type its input as it asks, add breakpoints while it is stopped, use gdb's console.">
                ⚡ Live debug
              </button>
            )}
          </>
        )}
        <button className={`btn${safety.pref.on ? " on" : ""}`} type="button" aria-pressed={safety.pref.on} onClick={() => safety.setOn(!safety.pref.on)} title="Check the program against safety and security rules (CWE, CERT, MISRA, AUTOSAR)">
          🛡 Safety
        </button>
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
            readOnly: !!session || live.active,
            readOnlyMessage: { value: "Stop debugging to edit the program." },
            glyphMargin: canDebug,
            minimap: { enabled: false },
            fontSize: prefs.editorFont,
            wordWrap: prefs.wordWrap ? "on" : "off",
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: styleOf(prefs.style).indent,
            insertSpaces: true,
            detectIndentation: false,
            ariaLabel: `Playground code editor. Ctrl+Enter runs it.${canDebug ? " F9 sets or removes a breakpoint on the current line." : ""} Press Ctrl+M to make the Tab key move focus out of the editor.`,
            accessibilitySupport: "auto",
          }}
        />
      </div>
      {safety.pref.on && (
        <div className="pg-safety">
          <SafetyPanel s={safety} onJump={(_file, line, column) => jumpTo(line, column)} />
        </div>
      )}
      <details className="stdin pg-stdin">
        <summary>Program input (stdin){s.stdin ? " ·  has input" : ""}</summary>
        <textarea value={s.stdin} onChange={(e) => updatePlayground({ stdin: e.target.value })} rows={3} aria-label="Program input (stdin)" readOnly={!!session || live.active} />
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
        {!busy && !error && !result && !live.active && (
          <p className="muted">
            Press Run (Ctrl+Enter). The output appears here.
            {canDebug && " Or press Debug to step through the program line by line, forwards and backwards, watching its variables. Click left of a line number for a breakpoint."}
          </p>
        )}
        {live.active && !session && !live.compileOutput && live.ui && (
          <p className="muted" role="status">
            {live.ui.status}
          </p>
        )}
        {live.compileOutput !== null && (
          <div className="banner error" role="alert">
            It did not compile, so there is nothing to debug.
            <pre className="console err">{live.compileOutput}</pre>
          </div>
        )}
        {canDebug && !session && (
          <Breakpoints list={dbg.breakpoints} onClear={dbg.clearBreakpoints} onEdit={editBreakpoint} />
        )}
        {session && !busy && (
          <>
            <Breakpoints list={dbg.breakpoints} onClear={dbg.clearBreakpoints} onEdit={editBreakpoint} problems={conditionProblems(session.trace)} />
            <DebugPanel
              session={session}
              index={dbg.step}
              frame={dbg.frame}
              onMove={dbg.act}
              onIndex={dbg.setStep}
              onFrame={dbg.setFrame}
              addWatch={watches.with}
              {...(live.ui
                ? { live: live.ui }
                : {
                    prints,
                    onPrint: printExpr,
                    onClearPrints: () => setPrints([]),
                    memory: {
                      on: memory.on,
                      onToggle: (on: boolean) => {
                        memory.set(on);
                        if (on) void run("debug", { at: dbg.step, memory: true });
                      },
                    },
                  })}
              onWatches={(list) => {
                watches.set(list);
                if (live.ui) live.ui.onWatches(list);
                else void run("debug", { watches: list, at: dbg.step });
              }}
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

