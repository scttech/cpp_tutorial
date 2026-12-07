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
import { MONACO_THEME } from "./CodeEditor";
import { CopyButton } from "./CopyButton";

const SEVERITY = { error: 8, warning: 4, note: 2 } as const;
const MODEL_PATH = "playground/main.cpp";
const OWNER = "playground";

/** Plain text with `backticks` shown as code (friendly messages are not full markdown). */
const Inline = ({ text }: { text: string }) => <>{text.split("`").map((p, i) => (i % 2 ? <code key={i}>{p}</code> : p))}</>;

/** The scratch program: an editor, Run, the program's input, and its output. Nothing here is graded or recorded. */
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

  const run = async () => {
    if (abortRef.current) return;
    const ctl = new AbortController();
    abortRef.current = ctl;
    setBusy(true);
    setError(null);
    try {
      const cur = getPlayground(); // the latest code, not the one captured by this render
      const res = await runner.run(
        { mode: "run", userFiles: { "main.cpp": cur.code }, testFiles: {}, flags: playgroundFlags(cur, sanitizers, runner.id === "server"), stdin: cur.stdin, limits: { wallMs: 10_000 } },
        ctl.signal,
      );
      setResult({ ...res, diagnostics: withFriendly(res.diagnostics) });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") setError("Run cancelled.");
      else setError(e instanceof RunnerError ? e.message : `Unexpected error: ${String(e)}`);
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  };
  runRef.current = () => void run();

  const onMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runRef.current());
    editor.focus();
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
    <div className={`pg pg-${mode}`}>
      <div className="pg-bar">
        <h2 className="pg-title">Playground</h2>
        <label className="pg-opt">
          <span className="sr">C++ standard</span>
          <select value={s.std} onChange={(e) => updatePlayground({ std: e.target.value as Standard })} aria-label="C++ standard">
            <option value="c++17">C++17</option>
            <option value="c++20">C++20</option>
            <option value="c++23">C++23</option>
          </select>
        </label>
        <label className="pg-opt">
          <span className="sr">Run-time checks</span>
          <select value={sanitizers ? s.checks : "none"} onChange={(e) => updatePlayground({ checks: e.target.value as Checks })} aria-label="Run-time checks" disabled={!sanitizers} title={sanitizers ? "" : "Sanitizers need the Docker runner"}>
            <option value="none">No sanitizer</option>
            <option value="address">Memory + UB (ASan, UBSan)</option>
            <option value="thread">Threads (TSan)</option>
          </select>
        </label>
        <span className="spacer" />
        {busy ? (
          <button className="btn" type="button" onClick={() => abortRef.current?.abort()}>
            Cancel
          </button>
        ) : (
          <button className="btn primary" type="button" onClick={() => void run()} title="Ctrl+Enter">
            ▶ Run
          </button>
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
            minimap: { enabled: false },
            fontSize: prefs.editorFont,
            wordWrap: prefs.wordWrap ? "on" : "off",
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 4,
            ariaLabel: "Playground code editor. Ctrl+Enter runs it. Press Ctrl+M to make the Tab key move focus out of the editor.",
            accessibilitySupport: "auto",
          }}
        />
      </div>
      <details className="stdin pg-stdin">
        <summary>Program input (stdin){s.stdin ? " ·  has input" : ""}</summary>
        <textarea value={s.stdin} onChange={(e) => updatePlayground({ stdin: e.target.value })} rows={3} aria-label="Program input (stdin)" />
      </details>
      <section className="pg-out" aria-label="Output" tabIndex={0}>
        {busy && (
          <p className="muted" role="status">
            Running…
          </p>
        )}
        {error && (
          <p className="banner error" role="alert">
            {error}
          </p>
        )}
        {!busy && !error && !result && <p className="muted">Press Run (Ctrl+Enter). The output appears here.</p>}
        {result && !busy && (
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

