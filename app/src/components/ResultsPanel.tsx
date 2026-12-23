import { useState } from "react";
import { Link } from "react-router-dom";
import { getLesson } from "../content/loader";
import { shortName, stepOf, stepStatuses } from "../content/steps";
import type { StepMeta } from "../content/types";
import { ALL_STEPS } from "./StepNav";
import { Tabs, panelProps } from "./Tabs";
import { explainReport } from "../diagnostics/runtimeReports";
import type { CompileDiagnostic, ReportFrame, RunResult, RuntimeReport, Tier, TestResult } from "../runner/types";

const TIERS: { id: Tier; label: string }[] = [
  { id: "works", label: "Works" },
  { id: "robust", label: "Robust" },
  { id: "fast", label: "Fast" },
  { id: "clean", label: "Clean" },
];

// Icon + text (never colour alone) so pass/fail is readable for colour-blind users.
const STATUS: Record<TestResult["status"], { icon: string; label: string }> = {
  pass: { icon: "✔", label: "Passed" },
  fail: { icon: "✘", label: "Failed" },
  error: { icon: "⚠", label: "Crashed" },
  timeout: { icon: "⏱", label: "Timed out" },
};

type ResultTab = "tests" | "console" | "problems";

interface Props {
  result: RunResult | null;
  kind: "run" | "test" | null;
  busy: boolean;
  error: string | null;
  declaredTiers: Tier[];
  onJump(d: CompileDiagnostic): void;
  /** Present when the AI tutor is set up: adds an "Explain this error" button to each problem. */
  onExplain?(d: CompileDiagnostic): void;
  /** Present when the debugger can record one test: adds "Debug this test" to each test that did not pass. */
  onDebugTest?(name: string): void;
  /** What the spinner says (default "Running…"). */
  busyText?: string;
  /** A lesson cut into steps: the results lead with the step on show. */
  stepView?: StepView;
}

export interface StepView {
  steps: readonly StepMeta[];
  /** The step on show (ALL_STEPS shows every test, as a lesson without steps does). */
  active: string;
  done: ReadonlySet<string>;
  onSelect(id: string): void;
}

export function ResultsPanel({ result, kind, busy, error, declaredTiers, onJump, onExplain, onDebugTest, busyText, stepView }: Props) {
  const [tab, setTab] = useState<ResultTab>("tests");
  const problems = result?.diagnostics.filter((d) => d.severity !== "note") ?? [];
  const nErr = problems.filter((d) => d.severity === "error").length;

  return (
    <section className="results" aria-label="Results">
      <Tabs<ResultTab>
        prefix="results"
        label="Results"
        tabs={[
          { id: "tests", label: "Tests" },
          { id: "console", label: "Console" },
          { id: "problems", label: `Problems${problems.length ? ` (${problems.length})` : ""}` },
        ]}
        value={tab}
        onChange={setTab}
      >
        {busy && <span className="spinner" role="status">{busyText ?? "Running…"}</span>}
        {result && !busy && <span className="timing">compile {result.timings.compileMs} ms · run {result.timings.runMs} ms</span>}
      </Tabs>
      <div className="panel-body" {...panelProps("results", tab)} tabIndex={0}>
        {error && <p className="banner error" role="alert">{error}</p>}
        {!result && !error && <p className="muted">Press <b>Run Tests</b> (Ctrl+Shift+Enter) to check your solution, or <b>Run</b> (Ctrl+Enter) to just run it.</p>}
        {result?.report && tab !== "problems" && <RuntimeCard report={result.report} raw={result.stderr} stopped={result.tests.filter((t) => t.message?.startsWith("stopped by a sanitizer")).length} />}
        {result && tab === "tests" && <Tests result={result} kind={kind} declared={declaredTiers} nErr={nErr} onStart={() => setTab("problems")} onDebug={busy ? undefined : onDebugTest} stepView={stepView} />}
        {result && tab === "console" && <Console result={result} />}
        {result && tab === "problems" && <Problems diags={result.diagnostics} onJump={onJump} onExplain={onExplain} raw={result.compileOutput} />}
      </div>
    </section>
  );
}

interface TestsProps {
  result: RunResult;
  kind: "run" | "test" | null;
  declared: Tier[];
  nErr: number;
  onStart(): void;
  onDebug?(name: string): void;
  stepView?: StepView;
}

function Tests({ result, kind, declared, nErr, onStart, onDebug, stepView }: Readonly<TestsProps>) {
  if (!result.compiled) {
    const first = result.diagnostics.find((d) => d.severity === "error");
    return (
      <>
        <p className="banner error">
          Your code did not compile ({nErr} error{nErr === 1 ? "" : "s"}). See the{" "}
          <button className="link" onClick={onStart}>
            Problems
          </button>{" "}
          tab.
        </p>
        {first?.friendly && (
          <p className="start-here">
            <b>Start with the first error:</b> <Inline text={first.friendly} />
          </p>
        )}
      </>
    );
  }
  if (kind !== "test") return <p className="muted">That was a plain run. Press <b>Run Tests</b> to grade it.</p>;
  if (result.tests.length === 0) return <p className="banner error">No test results were produced.{result.signal ? ` The program ended with ${result.signal}.` : ""}</p>;

  const step = stepView && stepView.active !== ALL_STEPS ? stepView.steps.find((s) => s.id === stepView.active) : undefined;
  if (stepView && step) return <StepResults result={result} declared={declared} onDebug={onDebug} view={stepView} step={step} />;

  const pass = result.tests.filter((t) => t.status === "pass").length;
  return (
    <>
      {result.timedOut ? (
        <p className="banner error" role="status">
          The run was stopped by the time limit: {pass} of {result.tests.length} tests had passed when it ended, and the rest never ran. Look for a loop that does not
          end, or a thread that waits for ever (a deadlock, or a notification that never comes).
        </p>
      ) : (
        <p className={pass === result.tests.length ? "banner ok" : "banner"} role="status">
          {pass === result.tests.length ? "All tests passed 🎉" : `${pass} of ${result.tests.length} tests passed`}
        </p>
      )}
      <TierSections tests={result.tests} declared={declared} onDebug={onDebug} />
    </>
  );
}

/** The tests, one list per tier the lesson declares. Inside a step the tests lose the step's prefix and a tier with no test of the step is left out. */
function TierSections({ tests, declared, onDebug, steps, hideEmpty = false }: { tests: TestResult[]; declared: Tier[]; onDebug?(name: string): void; steps?: readonly StepMeta[]; hideEmpty?: boolean }) {
  return (
    <>
      {TIERS.filter((t) => declared.includes(t.id)).map((tier) => {
        const rows = tests.filter((t) => (t.tier ?? "works") === tier.id);
        if (hideEmpty && rows.length === 0) return null;
        const done = rows.length > 0 && rows.every((r) => r.status === "pass");
        return (
          <div key={tier.id} className="tier">
            <h4>
              {tier.label} {done ? <span className="badge ok">{hideEmpty ? "passing" : "earned"}</span> : <span className="badge">{rows.filter((r) => r.status === "pass").length}/{rows.length}</span>}
            </h4>
            <ul className="tests">
              {rows.map((t, i) => (
                <li key={i} className={`t-${t.status}`}>
                  <span className="ico" aria-hidden="true">{STATUS[t.status].icon}</span>
                  <span className="sr">{STATUS[t.status].label}: </span>
                  <span className="tname">{steps ? shortName(t.name, stepOf(t.name, steps)) : t.name}</span>
                  {onDebug && t.status !== "pass" && !t.source && (
                    <button className="link t-debug" type="button" onClick={() => onDebug(t.name)} aria-label={`Debug this test: ${t.name}`}>
                      Debug this test
                    </button>
                  )}
                  {t.message && <pre className="tmsg">{t.message}</pre>}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </>
  );
}

/** A lesson with steps: the results of the step on show, then where the other steps stand, then the checks that belong to no step. */
function StepResults({ result, declared, onDebug, view, step }: { result: RunResult; declared: Tier[]; onDebug?(name: string): void; view: StepView; step: StepMeta }) {
  const stat = stepStatuses(result.tests, view.steps);
  const me = stat.steps.find((s) => s.id === step.id)!;
  const mine = result.tests.filter((t) => stepOf(t.name, view.steps)?.id === step.id);
  const wide = result.tests.filter((t) => !stepOf(t.name, view.steps));
  const next = view.steps.slice(view.steps.findIndex((s) => s.id === step.id) + 1).find((s) => !stat.steps.find((x) => x.id === s.id)?.done);
  return (
    <>
      {result.timedOut ? (
        <p className="banner error" role="status">
          The run was stopped by the time limit, so the tests after the one that was running never ran. Look for a loop that does not end.
        </p>
      ) : me.total === 0 ? (
        <p className="banner" role="status">This run has no tests for the step "{step.title}".</p>
      ) : (
        <p className={me.done ? "banner ok" : "banner"} role="status">
          {me.done ? `Step done: ${step.title} 🎉` : `${step.title}: ${me.passed} of ${me.total} tests passed`}
          {me.done && next && (
            <>
              {" "}
              <button className="link" type="button" onClick={() => view.onSelect(next.id)}>
                Next: {next.title} →
              </button>
            </>
          )}
        </p>
      )}
      <TierSections tests={mine} declared={declared} onDebug={onDebug} steps={view.steps} hideEmpty />
      <div className="tier other-steps">
        <h4>All steps</h4>
        <ul className="tests">
          {view.steps.map((s) => {
            const x = stat.steps.find((y) => y.id === s.id)!;
            const isDone = x.done || (view.done.has(s.id) && x.total === 0);
            return (
              <li key={s.id} className={isDone ? "t-pass" : x.total === 0 ? "" : "t-fail"}>
                <span className="ico" aria-hidden="true">{isDone ? "✔" : "○"}</span>
                <button type="button" className="link" aria-current={s.id === step.id ? "step" : undefined} onClick={() => view.onSelect(s.id)}>
                  {s.title}
                </button>
                <span className="muted"> {x.total === 0 ? (isDone ? "done earlier" : "not run") : x.done ? "done" : `${x.passed} of ${x.total} passed`}</span>
              </li>
            );
          })}
        </ul>
      </div>
      {wide.length > 0 && (
        <details className="tier">
          <summary>
            Checks for the whole lesson: {wide.filter((t) => t.status === "pass").length} of {wide.length} passed
          </summary>
          <TierSections tests={wide} declared={declared} onDebug={onDebug} hideEmpty />
        </details>
      )}
    </>
  );
}

/** What a sanitizer found, in plain language: the headline, the explanation, where it happened and where the memory came from. */
function RuntimeCard({ report, raw, stopped }: { report: RuntimeReport; raw: string; stopped: number }) {
  const why = explainReport(report);
  const at = (f: ReportFrame) => `${f.file}:${f.line}`;
  return (
    <div className="runtime-card" role="alert">
      <p className="banner error">
        <b>{why?.title ?? report.summary}</b>
        {report.location && (
          <>
            {" "}at <code>{report.location.file}:{report.location.line}</code>
          </>
        )}
        {stopped > 1 && <span className="muted"> ({stopped} tests were stopped by a sanitizer; this is the first)</span>}
      </p>
      {why && (
        <p className="start-here">
          <Inline text={why.text} />
        </p>
      )}
      <LessonLink id={why?.lesson ?? undefined} />
      {(report.frames.length > 0 || report.allocatedAt || report.freedAt || report.previousAt) && (
        <ul className="frames">
          {report.frames.map((f, i) => (
            <li key={i}>
              {i === 0 ? "happened in" : "called from"} <code>{f.function || "(unknown)"}</code> at <code>{at(f)}</code>
            </li>
          ))}
          {report.freedAt && (
            <li>
              freed at <code>{at(report.freedAt)}</code>
            </li>
          )}
          {report.allocatedAt && (
            <li>
              allocated at <code>{at(report.allocatedAt)}</code>
            </li>
          )}
          {report.previousAt && (
            <li>
              {report.previousAccess ? `the other thread (${report.previousAccess.toLowerCase()})` : "the other thread"} at <code>{at(report.previousAt)}</code>
            </li>
          )}
        </ul>
      )}
      <details className="raw">
        <summary>Sanitizer report ({report.tool})</summary>
        <pre className="console err">{raw}</pre>
      </details>
    </div>
  );
}

function Console({ result }: { result: RunResult }) {
  if (!result.compiled) return <p className="muted">Nothing ran: compilation failed.</p>;
  return (
    <>
      <div className="meta">
        {result.timedOut ? <span className="badge bad">⏱ timed out (infinite loop?)</span> : result.signal ? <span className="badge bad">⚠ {result.signal}</span> : <span className="badge">exit code {result.exitCode}</span>}
      </div>
      <h4>stdout</h4>
      <pre className="console">{result.stdout || <span className="muted">(empty)</span>}</pre>
      {result.stderr && (
        <>
          <h4>stderr</h4>
          <pre className="console err">{result.stderr}</pre>
        </>
      )}
    </>
  );
}

/** Renders `backticked` spans as inline code (friendly messages are plain text, not full markdown). */
function Inline({ text }: { text: string }) {
  return (
    <>
      {text.split("`").map((part, i) => (i % 2 === 1 ? <code key={i}>{part}</code> : part))}
    </>
  );
}

function LessonLink({ id }: { id?: string }) {
  const lesson = id ? getLesson(id) : undefined;
  if (!lesson) return null;
  return (
    <Link className="learn-more" to={`/lesson/${lesson.meta.id}`}>
      Learn more: {lesson.meta.title}
    </Link>
  );
}

function Explained({ d }: { d: CompileDiagnostic }) {
  return (
    <>
      <span className="ptext">{d.friendly ? <Inline text={d.friendly} /> : d.message}</span>
      {d.friendly && (
        <details className="raw">
          <summary>Compiler message</summary>
          <code>{d.message}</code>
        </details>
      )}
    </>
  );
}

function Problems({ diags, onJump, onExplain, raw }: { diags: CompileDiagnostic[]; onJump(d: CompileDiagnostic): void; onExplain?(d: CompileDiagnostic): void; raw: string }) {
  const [showRaw, setShowRaw] = useState(false);
  // Notes explain the diagnostic before them ("candidate function not viable..."): nest them under it.
  const groups: { main: CompileDiagnostic; notes: CompileDiagnostic[] }[] = [];
  for (const d of diags) {
    if (d.severity === "note" && groups.length > 0) groups[groups.length - 1]!.notes.push(d);
    else if (d.severity !== "note") groups.push({ main: d, notes: [] });
  }
  if (groups.length === 0 && !raw.trim()) return <p className="muted">No compiler errors or warnings. ✔</p>;
  return (
    <>
      <ul className="problems">
        {groups.map(({ main: d, notes }, i) => (
          <li key={i}>
            <button className={`prob ${d.severity}`} onClick={() => onJump(d)}>
              <span className="ico" aria-hidden="true">{d.severity === "error" ? "✘" : "⚠"}</span>
              <span className="sr">{d.severity}: </span>
              <code className="loc">{d.line > 0 ? `${d.file}:${d.line}:${d.column}` : d.file}</code>
              <Explained d={d} />
            </button>
            <LessonLink id={d.friendlyLesson} />
            {onExplain && (
              <button className="link explain" onClick={() => onExplain(d)}>
                Explain this error (AI tutor)
              </button>
            )}
            {notes.length > 0 && (
              <ul className="notes">
                {notes.map((n, j) => (
                  <li key={j}>
                    <Explained d={n} />
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <button className="link" onClick={() => setShowRaw((s) => !s)}>{showRaw ? "Hide" : "Show"} raw compiler output</button>
      {showRaw && <pre className="console">{raw}</pre>}
    </>
  );
}
