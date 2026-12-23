import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { CodeEditor, lessonFileOf, lessonModel } from "../components/CodeEditor";
import { languageOf } from "../components/fileTreeModel";
import { formatSource } from "../format/format";
import { getPrefs, usePrefs } from "../prefs/prefs";
import { Breakpoints } from "../debugger/Breakpoints";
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
import { CompareView } from "../components/CompareView";
import { FlagButton } from "../components/FlagButton";
import { CodeBlock } from "../components/CopyButton";
import { summarizeResult } from "../state/flags";
import { GotchaList } from "../components/GotchaList";
import { HintLadder } from "../components/HintLadder";
import { TutorPanel } from "../components/TutorPanel";
import { Tabs, panelProps } from "../components/Tabs";
import type { TabDef } from "../components/Tabs";
import type { TutorRequest } from "../components/TutorPanel";
import { useTutorSettings } from "../tutor/settings";
import { Markdown } from "../components/Markdown";
import { ResultsPanel } from "../components/ResultsPanel";
import { ALL_STEPS, StepNav } from "../components/StepNav";
import { firstOpenStep, splitSteps, stepFiles, stepsPassed } from "../content/steps";
import { SafetyPanel } from "../safety/SafetyPanel";
import { useSafety } from "../safety/useSafety";
import { getLesson } from "../content/loader";
import { withFriendly } from "../diagnostics/friendly";
import type { Lesson } from "../content/types";
import { RunnerError, runner } from "../runner";
import type { CompileDiagnostic, RunResult, Tier } from "../runner";
import { countCodeLines } from "../state/recorder";
import { getState, update, recordResolve, recordRun, revealHint, revealSolution, useAllProgress, useProgress } from "../state/store";
import { describeInterval, dueResolves, isClean, passedAll, resolveConfig } from "../state/resolves";
import type { ResolveOutcome } from "../state/resolves";
import { localDate } from "../state/streak";
import { useActiveTime } from "../state/useActiveTime";
import { isRunnable, unrunnableReason } from "./Home";
import { useToolchain } from "../runner/useToolchain";

const TIER_ORDER: Tier[] = ["works", "robust", "fast", "clean"];

export function LessonPage() {
  const { id = "" } = useParams();
  const wantsResolve = useSearchParams()[0].get("resolve") === "1";
  const complete = useProgress(id).status === "complete";
  const lesson = getLesson(id);
  if (!lesson) {
    return (
      <main className="page">
        <p>
          Lesson not found. <Link to="/">Back to the course map</Link>
        </p>
      </main>
    );
  }
  // key= resets all editor/result state when navigating between lessons
  // A re-solve is only for a lesson that has been passed.
  const resolving = wantsResolve && complete;
  return <LessonView key={`${lesson.meta.id}:${resolving}`} lesson={lesson} resolving={resolving} />;
}

type LeftTab = "lesson" | "fast" | "gotchas" | "hints" | "tutor";

/** Tabs follow lesson.yaml: editable files first, then read-only ones, then anything else. */
function orderFiles(lesson: Lesson, files: Record<string, string>): Record<string, string> {
  const wanted = [...lesson.meta.files.editable, ...(lesson.meta.files.readonly ?? [])];
  const names = [...wanted.filter((n) => n in files), ...Object.keys(files).filter((n) => !wanted.includes(n)).sort()];
  return Object.fromEntries(names.map((n) => [n, files[n] as string]));
}

/** A saved project holds only what the student wrote: never overwrite a read-only file with an older copy. */
function editableOnly(meta: Lesson["meta"], saved: Record<string, string> | undefined): Record<string, string> {
  return Object.fromEntries(Object.entries(saved ?? {}).filter(([n]) => meta.files.editable.includes(n)));
}

/** What the spinner says while the debugger records ("" is the program, a name is a test). */
function recordingText(debugging: string | null): string | undefined {
  if (debugging === null) return undefined;
  return debugging === "" ? "Recording the run line by line…" : "Recording the test line by line…";
}

const clock = (ms: number): string => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/** Previous / next step, under a step's text. */
function StepPager({ steps, active, onSelect }: { steps: readonly { id: string; title: string }[]; active: string; onSelect(id: string): void }) {
  const i = steps.findIndex((s) => s.id === active);
  const prev = steps[i - 1];
  const next = steps[i + 1];
  if (!prev && !next) return null;
  return (
    <p className="step-pager">
      {prev && (
        <button type="button" className="btn" onClick={() => onSelect(prev.id)}>
          ← {prev.title}
        </button>
      )}
      {next && (
        <button type="button" className="btn" onClick={() => onSelect(next.id)}>
          {next.title} →
        </button>
      )}
    </p>
  );
}

function LessonView({ lesson, resolving }: { lesson: Lesson; resolving: boolean }) {
  const { meta } = lesson;
  const progress = useProgress(meta.id);
  const readonlyFiles = meta.files.readonly ?? [];
  const [files, setFiles] = useState<Record<string, string>>(() =>
    orderFiles(lesson, resolving ? { ...lesson.starter } : { ...lesson.starter, ...editableOnly(meta, progress.lastCode) }),
  );
  const [active, setActive] = useState(() => {
    const first = stepFiles(meta.steps ?? [], firstOpenStep(meta.steps ?? [], new Set(progress.stepsDone ?? [])), Object.keys(files));
    return first.find((n) => meta.files.editable.includes(n)) ?? first[0] ?? meta.files.editable[0] ?? Object.keys(lesson.starter)[0] ?? "main.cpp";
  });
  const [stdin, setStdin] = useState("");
  const [result, setResult] = useState<RunResult | null>(null);
  const [kind, setKind] = useState<"run" | "test" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeTime = useActiveTime(meta.id);
  const all = useAllProgress();
  const pace = all.settings.pace;
  // Re-solve session: nothing here touches the saved solution, the hint counter or the attempt statistics.
  const startedAt = useRef(Date.now());
  const [now, setNow] = useState(Date.now());
  const [rHints, setRHints] = useState(0);
  const [rRevealed, setRRevealed] = useState(false);
  const [outcome, setOutcome] = useState<{ out: ResolveOutcome; due: string } | null>(null);
  const outcomeRef = useRef(outcome);
  outcomeRef.current = outcome;
  const finishRef = useRef<(passed: boolean) => void>(() => undefined);
  useEffect(() => {
    if (!resolving || outcome) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [resolving, outcome]);
  const prefs = usePrefs();
  const dueForResolve = !resolving && dueResolves(all, localDate(new Date()), resolveConfig(prefs)).some((d) => d.lessonId === meta.id);
  // "Fast" pace (experienced programmers) opens the one-screen summary first
  const [leftTab, setLeftTab] = useState<LeftTab>(pace === "fast" && lesson.fastMd ? "fast" : "lesson");
  // Steps (a lesson with several tasks): which one is on show, and which are done. Free order; it opens on the first one not done yet.
  const steps = useMemo(() => meta.steps ?? [], [meta.steps]);
  const stepText = useMemo(() => (steps.length > 0 ? splitSteps(lesson.lessonMd, steps) : null), [lesson.lessonMd, steps]);
  const [stepSel, setStepSel] = useState<string>(() => firstOpenStep(steps, new Set(progress.stepsDone ?? [])));
  // the editor shows the files of the step on show (everything for "Whole lesson"); the others stay in the project
  const shownNames = useMemo(() => stepFiles(steps, stepSel, Object.keys(files)), [steps, stepSel, files]);
  const shownFiles = useMemo(() => Object.fromEntries(shownNames.map((n) => [n, files[n] as string])), [shownNames, files]);
  // the open file is always one that is shown: right away on a step change, so the editor never gets a file it cannot see
  const shownActive = shownNames.includes(active) ? active : (shownNames.find((n) => meta.files.editable.includes(n)) ?? shownNames[0] ?? active);
  useEffect(() => {
    if (shownActive !== active) setActive(shownActive);
  }, [shownActive, active]);
  // choosing a step brings its text into view: the stepper goes to the top of the panel, with the step right under it
  const stepTop = useRef<HTMLDivElement>(null);
  const scrollToSteps = useRef(false);
  const selectStep = (id: string) => {
    setStepSel(id);
    setLeftTab("lesson");
    scrollToSteps.current = true;
  };
  useEffect(() => {
    if (!scrollToSteps.current) return;
    scrollToSteps.current = false;
    stepTop.current?.scrollIntoView?.({ block: "start" });
  }, [stepSel, leftTab]);
  const doneSteps = useMemo(
    () => new Set([...(progress.stepsDone ?? []), ...(result && kind === "test" ? stepsPassed(result, steps) : [])]),
    [progress.stepsDone, result, kind, steps],
  );
  const [solution, setSolution] = useState<Record<string, string> | null>(null);
  const [comparing, setComparing] = useState(false);
  const [jump, setJump] = useState<{ file: string; line: number; column: number; nonce: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const toolchain = useToolchain();
  const hasTutorKey = useTutorSettings().apiKey !== "";
  const [tutorRequest, setTutorRequest] = useState<TutorRequest | null>(null);
  const filesRef = useRef(files);
  filesRef.current = files;
  // The debugger (Docker runner): Debug records what Run runs; "Debug this test" records one test of Run Tests. Neither is
  // graded or counted as a run.
  const canDebug = runner.capabilities.has("debugger");
  const safetyFlags = useMemo(() => (meta.flags ?? ["-std=c++20"]).filter((f) => f.startsWith("-std=")), [meta.flags]);
  const safety = useSafety(files, safetyFlags, meta.files.editable);
  const [debugging, setDebugging] = useState<string | null>(null); // what is being recorded: "" for the program, else a test's name
  const lastDebug = useRef<string | undefined>(undefined);
  const watches = useWatches();
  const memory = useMemoryPref();
  const [prints, setPrints] = useState<PrintEntry[]>([]);
  const printId = useRef(0);
  const liveAct = useRef<(a: Action) => boolean>(() => false);
  const dbg = useDebugger({
    intercept: (a) => liveAct.current(a),
    enabled: canDebug,
    fileOf: (model) => {
      const name = lessonFileOf(model);
      return name in filesRef.current ? name : null;
    },
    modelOf: (monaco, file) => (file in filesRef.current ? lessonModel(monaco, file, filesRef.current[file]!) : null),
    shownFile: active,
    showFile: setActive,
  });

  const live = useLiveDebugger(dbg, liveAct, watches.list);
  /** Live debugging: what Run runs, kept running under gdb on the runner and stepped from the page. */
  const goLive = () => {
    setError(null);
    setResult(null);
    setComparing(false);
    live.begin({ files: filesRef.current, flags: meta.flags ?? ["-std=c++20", "-Wall", "-Wextra"], ...(meta.libs ? { libs: meta.libs } : {}), input: stdin });
  };

  /** Print an expression once, at this step: from the recording when it was watched, else by recording the run again with it. */
  const printExpr = (expr: string): string | undefined => {
    const e = expr.trim();
    const problem = watchProblem(e);
    if (problem) return problem;
    if (!session) return "Start debugging first.";
    const now = printFromTrace(session.trace, dbg.step, e, ++printId.current);
    if (now) return void setPrints((p) => [now, ...p].slice(0, 20));
    if (watches.list.length >= MAX_WATCHES) return `Stop watching something first: the debugger evaluates at most ${MAX_WATCHES} expressions at every step.`;
    void debug(lastDebug.current, { at: dbg.step, print: e });
    return undefined;
  };
  /** A breakpoint's condition or hit count was edited: a new condition needs the run recorded again, at the same step. */
  const editBreakpoint = (b: Breakpoint, edit: { condition?: string; hits?: number }) => {
    if (dbg.editBreakpoint(b.file, b.line, edit) && session && !live.active) void debug(lastDebug.current, { watches: watches.list, at: dbg.step });
  };

  const declared = useMemo(() => TIER_ORDER.filter((t) => meta.tiers[t]), [meta.tiers]);

  const onChange = useCallback(
    (file: string, value: string) => {
      const next = { ...filesRef.current, [file]: value };
      filesRef.current = next;
      setFiles(next);
      if (!resolving) update(meta.id, (p) => ({ ...p, lastCode: next, status: p.status === "complete" ? "complete" : "in_progress" }));
    },
    [meta.id, resolving],
  );

  /** A lesson that grades the layout against its own format file must not have it reformatted to the learner's style. */
  const gradesLayout = useMemo(() => (meta.analyzers ?? []).some((a) => a.tool === "clang-format"), [meta.analyzers]);
  /** Format every editable C++ file in the learner's chosen style (Settings > Code style). */
  const formatAll = useCallback(async () => {
    const style = getPrefs().style;
    for (const name of meta.files.editable) {
      const text = filesRef.current[name];
      if (text === undefined || languageOf(name) !== "cpp") continue;
      const out = await formatSource(text, name, style);
      if (out !== text) onChange(name, out);
    }
  }, [meta.files.editable, onChange]);
  const formatClick = () => {
    setError(null);
    formatAll().catch((e: unknown) => setError(`Could not format the code: ${e instanceof Error ? e.message : String(e)}`));
  };

  const execute = useCallback(
    async (mode: "run" | "test") => {
      if (abortRef.current) return; // already running
      const ctl = new AbortController();
      abortRef.current = ctl;
      setBusy(true);
      setError(null);
      dbg.stop();
      try {
        if (getPrefs().formatOnRun && !gradesLayout) await formatAll().catch(() => undefined); // a formatter that cannot load must not stop a run
        const testFiles = mode === "test" ? await lesson.loadTests() : {};
        const res = await runner.run(
          {
            mode: mode === "test" && meta.grader === "variants" ? "grade" : mode,
            userFiles: filesRef.current,
            testFiles,
            flags: meta.flags ?? ["-std=c++20", "-Wall", "-Wextra"],
            libs: meta.libs,
            analyzers: mode === "run" ? undefined : meta.analyzers,
            stdin: mode === "run" ? stdin : undefined,
            limits: meta.limits ?? {},
          },
          ctl.signal,
        );
        const shown: RunResult = { ...res, diagnostics: withFriendly(res.diagnostics) };
        setResult(shown);
        setKind(mode);
        activeTime.flush(); // so the time to the first pass includes everything up to this run
        if (!resolving) recordRun({ lessonId: meta.id, mode, declaredTiers: declared, result: shown, userLines: countCodeLines(filesRef.current, meta.files.editable), steps: meta.steps });
        else if (mode === "test" && !outcomeRef.current && passedAll(shown)) finishRef.current(true);
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") setError("Run cancelled.");
        else setError(e instanceof RunnerError ? e.message : `Unexpected error: ${String(e)}`);
      } finally {
        abortRef.current = null;
        setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dbg.stop only clears state
    [lesson, meta, declared, stdin, resolving, activeTime, formatAll, gradesLayout],
  );

  /** Record a run (test undefined: what Run runs; else that one test of the lesson's tests) and open the debugger. */
  const debug = async (test?: string, again?: { watches?: string[]; at: number; memory?: boolean; print?: string }) => {
    if (abortRef.current) return;
    const ctl = new AbortController();
    abortRef.current = ctl;
    lastDebug.current = test;
    setBusy(true);
    setDebugging(test ?? "");
    setError(null);
    setComparing(false);
    dbg.stop();
    if (!again) setPrints([]);
    // an expression to print once is recorded as one more watch, which the panel does not list
    const base = again?.watches ?? watches.list;
    const toWatch = again?.print && !base.includes(again.print) ? [...base, again.print] : base;
    try {
      const res = await runner.run(
        {
          mode: "debug",
          ...(toWatch.length > 0 ? { watches: toWatch } : {}),
          ...(dbg.conditions().length > 0 ? { conditions: dbg.conditions() } : {}),
          ...((again?.memory ?? memory.on) ? { memory: true } : {}),
          userFiles: filesRef.current,
          testFiles: test === undefined ? {} : await lesson.loadTests(),
          flags: meta.flags ?? ["-std=c++20", "-Wall", "-Wextra"],
          libs: meta.libs,
          stdin: test === undefined ? stdin : undefined,
          debugTest: test,
          // the debugger (gdb) runs the program much slower, and needs memory of its own
          limits: { ...meta.limits, wallMs: 10_000, memoryMb: Math.max(meta.limits?.memoryMb ?? 0, 512) },
        },
        ctl.signal,
      );
      if (!res.compiled) {
        // the compiler's problems are shown where Run shows them
        setResult({ ...res, diagnostics: withFriendly(res.diagnostics) });
        setKind("run");
        setError("It did not compile, so there is nothing to debug. See the Problems tab.");
      } else if (res.trace) {
        dbg.start(
          {
            trace: res.trace,
            stdout: res.stdout,
            stderr: res.stderr,
            ...(test === undefined ? {} : { test: { name: test, result: res.tests.find((t) => t.name === test) } }),
            ...(toWatch.length > base.length ? { hiddenWatches: toWatch.length - base.length } : {}),
          },
          again?.at,
        );
        const printed = again?.print ? printFromTrace(res.trace, Math.min(again.at, res.trace.steps.length - 1), again.print, ++printId.current) : null;
        if (printed) setPrints((p) => [printed, ...p].slice(0, 20));
      } else {
        setError("The debugger could not record this run. Press Run to see what the program does.");
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") setError("Debugging cancelled.");
      else setError(e instanceof RunnerError ? e.message : `Unexpected error: ${String(e)}`);
    } finally {
      abortRef.current = null;
      setBusy(false);
      setDebugging(null);
    }
  };

  const onJump = (d: CompileDiagnostic) => {
    if (files[d.file] !== undefined) {
      // a message in a file the current step hides (say, main.cpp): show the file by leaving the step for "Whole lesson"
      if (!shownNames.includes(d.file)) setStepSel(ALL_STEPS);
      setActive(d.file);
    }
    if (d.line > 0) setJump({ file: d.file, line: d.line, column: d.column, nonce: Date.now() });
  };

  const explainError = (d: CompileDiagnostic) => {
    setLeftTab("tutor");
    setTutorRequest({
      nonce: Date.now(),
      mode: "error",
      text: `Please explain this compiler message and why it happens (do not write the fix):
${d.file}:${d.line}:${d.column}: ${d.severity}: ${d.message}`,
    });
  };

  const reset = () => {
    if (!confirm("Reset your code to the starter? Your current code will be lost.")) return;
    const fresh = orderFiles(lesson, { ...lesson.starter });
    filesRef.current = fresh;
    setFiles(fresh);
    if (!resolving) update(meta.id, (p) => ({ ...p, lastCode: fresh }));
    setResult(null);
    setKind(null);
  };

  // Comparing with the reference shows the solution, so it counts as revealing it (once the lesson is passed, that costs nothing but the badges that need it unseen).
  const openCompare = async () => {
    if (comparing) return setComparing(false);
    if (!solution) {
      if (!progress.solutionRevealed && !confirm("Compare with the reference solution? This shows it, so it counts as revealing the solution (some badges require not revealing it).")) return;
      setSolution(await lesson.loadSolution());
      if (!progress.solutionRevealed) revealSolution(meta.id);
    }
    setComparing(true);
  };

  const askReview = () => {
    setLeftTab("tutor");
    setTutorRequest({ nonce: Date.now(), mode: "review", text: "Please review my solution." });
  };

  const reveal = async () => {
    const warning = resolving
      ? "Reveal the reference solution? This re-solve will then count as a miss (the lesson comes back in 3 days)."
      : "Reveal the reference solution? The lesson stays completable, but some badges require not revealing it.";
    if (!confirm(warning)) return;
    setSolution(await lesson.loadSolution());
    if (resolving) setRRevealed(true);
    else revealSolution(meta.id);
  };

  /** End the re-solve: record how it went and when the lesson is due next. Only once. */
  const finishResolve = (passed: boolean) => {
    if (outcomeRef.current) return;
    const out: ResolveOutcome = { passed, hintsUsed: rHints, solutionRevealed: rRevealed, ms: Date.now() - startedAt.current };
    recordResolve(meta.id, out);
    setOutcome({ out, due: getState().resolves[meta.id]?.due ?? "" });
  };
  finishRef.current = finishResolve;

  if (!isRunnable(lesson)) {
    return (
      <main className="page">
        <h1>{meta.title}</h1>
        <p className="banner">
          This lesson is not available in this version: {unrunnableReason(lesson)}. Run the full Docker version to try it. <Link to="/">Back</Link>
        </p>
      </main>
    );
  }

  const revealed = Math.min(resolving ? rHints : progress.hintsUsed, lesson.hints.length);
  const leftTabs: TabDef<LeftTab>[] = [
    { id: "lesson", label: "Lesson" },
    { id: "fast", label: "Fast summary" },
    ...(lesson.gotchas.length > 0 ? [{ id: "gotchas" as const, label: `Gotchas (${lesson.gotchas.length})` }] : []),
    { id: "hints", label: "Hints" },
    { id: "tutor", label: "Tutor" },
  ];

  const session = dbg.session;
  return (
    <main className={`lesson${session ? " debugging" : ""}`}>
      <aside className="left" aria-label="Lesson material">
        <Tabs<LeftTab> prefix="left" label="Lesson material" tabs={leftTabs} value={leftTab} onChange={setLeftTab} />
        <div className="left-body" {...panelProps("left", leftTab)} tabIndex={0}>
          {leftTab === "lesson" && !stepText && <Markdown>{lesson.lessonMd}</Markdown>}
          {leftTab === "lesson" && stepText && (
            <>
              {stepText.intro && <Markdown>{stepText.intro}</Markdown>}
              <div ref={stepTop}>
                <StepNav steps={steps} active={stepSel} done={doneSteps} onSelect={selectStep} />
              </div>
              {stepSel === ALL_STEPS ? (
                steps.map((s) => (
                  <section key={s.id} aria-label={s.title}>
                    <Markdown>{stepText.byId[s.id] ?? ""}</Markdown>
                  </section>
                ))
              ) : (
                <section aria-label={`Step: ${steps.find((s) => s.id === stepSel)?.title ?? ""}`}>
                  {doneSteps.has(stepSel) && <p className="banner ok">You have passed this step.</p>}
                  <Markdown>{stepText.byId[stepSel] ?? ""}</Markdown>
                  <StepPager steps={steps} active={stepSel} onSelect={selectStep} />
                </section>
              )}
            </>
          )}
          {leftTab === "fast" && <Markdown>{lesson.fastMd || "No fast summary for this lesson yet."}</Markdown>}
          {/* always mounted (just hidden) so the conversation lasts for the whole lesson visit */}
          <div hidden={leftTab !== "tutor"}>
            <TutorPanel lesson={lesson} files={files} result={result} progress={progress} request={tutorRequest} />
          </div>
          {leftTab === "gotchas" && <GotchaList gotchas={lesson.gotchas} />}
          {leftTab === "hints" && (
            <>
              <HintLadder
                hints={lesson.hints}
                revealed={revealed}
                onReveal={() => (resolving ? setRHints((n) => n + 1) : revealHint(meta.id))}
              />
              <hr />
              {solution ? (
                Object.entries(solution).map(([name, src]) => (
                  <div key={name}>
                    <h4>Reference solution: {name}</h4>
                    <CodeBlock className="console" runnable>{src}</CodeBlock>
                  </div>
                ))
              ) : (
                <button className="btn danger" onClick={() => void reveal()}>
                  Reveal solution…
                </button>
              )}
            </>
          )}
        </div>
      </aside>
      <section className="right" onKeyDown={dbg.onKeyDown}>
        <div className="toolbar">
          <Link to="/" className="link">
            ← Course map
          </Link>
          <h1>{meta.title}</h1>
          <span className="spacer" />
          {live.active ? (
            <button className="btn primary" type="button" onClick={live.end} title="End the live session and remove its container">
              ■ Stop live debugging
            </button>
          ) : session ? (
            <>
              <button className="btn" type="button" onClick={() => void debug(lastDebug.current)} disabled={busy} title="Record it again (after changing the input, say)">
                Debug again
              </button>
              <button className="btn primary" type="button" onClick={dbg.stop}>
                ■ Stop debugging
              </button>
            </>
          ) : (
            <>
              <button className="btn" onClick={() => void execute("run")} disabled={busy} title="Ctrl+Enter">
                ▶ Run
              </button>
              <button className="btn primary" onClick={() => void execute("test")} disabled={busy} title="Ctrl+Shift+Enter">
                ✔ Run Tests
              </button>
              {canDebug && (
                <button
                  className="btn"
                  type="button"
                  onClick={() => void debug()}
                  disabled={busy}
                  title="Record what Run runs, line by line, and step through it. Click left of a line number (or press F9) for a breakpoint."
                >
                  ⏯ Debug
                </button>
              )}
              <button className={`btn${safety.pref.on ? " on" : ""}`} type="button" aria-pressed={safety.pref.on} onClick={() => safety.setOn(!safety.pref.on)} title="Check the code against safety and security rules (CWE, CERT, MISRA, AUTOSAR)">
                🛡 Safety
              </button>
              {canDebug && live.available && (
                <button
                  className="btn"
                  type="button"
                  onClick={goLive}
                  disabled={busy}
                  title="Run the program for real under gdb and step it yourself: type its input as it asks, add breakpoints while it is stopped, use gdb's console."
                >
                  ⚡ Live debug
                </button>
              )}
            </>
          )}
          {busy && (
            <button className="btn" onClick={() => abortRef.current?.abort()}>
              Cancel
            </button>
          )}
          <button
            className="btn"
            type="button"
            onClick={formatClick}
            disabled={busy || !!session || live.active || gradesLayout}
            title={gradesLayout ? "This lesson grades your layout against the project's own format file, so it is not reformatted for you." : "Format your code in your chosen style (Settings > Code style). Shift+Alt+F formats the file you are in."}
          >
            Format
          </button>
          <button className="btn" onClick={reset} disabled={busy || !!session || live.active}>
            Reset
          </button>
          <FlagButton
            target={{ type: "lesson", id: meta.id }}
            collect={() => ({
              code: Object.fromEntries(Object.entries(filesRef.current).filter(([n]) => meta.files.editable.includes(n))),
              result: summarizeResult(result, kind),
              context: `${runner.label}${resolving ? ", re-solve" : ""}`,
            })}
          />
          {progress.status === "complete" && !resolving && (
            <>
              <button className="btn" type="button" aria-pressed={comparing} onClick={() => void openCompare()}>
                Compare with reference
              </button>
              <Link className="btn" to={`/lesson/${meta.id}?resolve=1`}>
                Re-solve
              </Link>
            </>
          )}
        </div>
        {dueForResolve && !comparing && (
          <p className="banner" role="status">
            This lesson is due for a re-solve: solve it again from the starter code to check that it stuck.{" "}
            <Link to={`/lesson/${meta.id}?resolve=1`}>Start the re-solve</Link>
          </p>
        )}
        {resolving && (
          <div className="resolve-bar" role="region" aria-label="Re-solve">
            {!outcome ? (
              <>
                <span>
                  <b>Re-solve</b> from the starter code. Your saved solution is not touched.
                </span>
                <span className="muted small">
                  {clock(now - startedAt.current)} · {rHints} hint{rHints === 1 ? "" : "s"}
                  {rRevealed ? " · solution shown" : ""}
                </span>
                <span className="spacer" />
                <button className="btn" type="button" onClick={() => finishResolve(false)}>
                  Give up
                </button>
                <Link className="btn" to={`/lesson/${meta.id}`}>
                  Leave
                </Link>
              </>
            ) : (
              <>
                <span role="status">
                  {isClean(outcome.out)
                    ? `Clean re-solve in ${clock(outcome.out.ms)}.`
                    : outcome.out.passed
                      ? `Passed in ${clock(outcome.out.ms)}, but ${outcome.out.solutionRevealed ? "you looked at the solution" : "you used a hint"}, so it counts as a miss.`
                      : "Counted as a miss."}{" "}
                  Next re-solve in {describeInterval(Math.max(1, Math.round((new Date(`${outcome.due}T00:00:00`).getTime() - new Date(`${localDate(new Date())}T00:00:00`).getTime()) / 86400000)))}.
                </span>
                <span className="spacer" />
                <Link className="btn primary" to="/">
                  Back to the course map
                </Link>
              </>
            )}
          </div>
        )}
        {toolchain.phase === "downloading" && (
          <p className="banner" role="status">
            Downloading the in-browser C++ compiler (about 90 MB, first visit only; your browser keeps it afterwards)
            {toolchain.progress.total > 0 && ` … ${Math.round((toolchain.progress.loaded / toolchain.progress.total) * 100)}%`}
          </p>
        )}
        {toolchain.phase === "failed" && (
          <p className="banner error" role="alert">
            Could not download the in-browser compiler: {toolchain.message}. Reload the page to try again.
          </p>
        )}
        <div className="panes">
          <div className="work">
        {comparing && solution && <div className="editor-wrap"><CompareView mine={files} reference={solution} onClose={() => setComparing(false)} onReview={hasTutorKey ? askReview : undefined} /></div>}
        <div className="editor-wrap" hidden={comparing}>
          <CodeEditor
            styleHints={!gradesLayout}
            files={shownFiles}
            active={shownActive}
            readonlyFiles={readonlyFiles}
            diagnostics={result?.diagnostics ?? []}
            onChange={onChange}
            onSelect={setActive}
            onRun={() => void execute("run")}
            onRunTests={() => void execute("test")}
            jumpTo={jump}
            onEditorMount={dbg.attach}
            glyphMargin={canDebug}
            safety={safety.pref.on ? safety.findings : undefined}
            locked={session || live.active ? "Stop debugging to edit the code." : undefined}
          />
        </div>
        <details className="stdin" hidden={comparing}>
          <summary>
            Program input (stdin) for <b>Run</b>
          </summary>
          <textarea value={stdin} onChange={(e) => setStdin(e.target.value)} rows={3} aria-label="Standard input" readOnly={!!session || live.active} />
        </details>
          </div>
          {session ? (
            <section className="results dbg-results" aria-labelledby="dbg-h">
              <h2 className="sr" id="dbg-h">
                Debugger
              </h2>
              <Breakpoints list={dbg.breakpoints} onClear={dbg.clearBreakpoints} files={Object.keys(files).length > 1} onEdit={editBreakpoint} problems={conditionProblems(session.trace)} />
              <DebugPanel
                session={session}
                index={dbg.step}
                frame={dbg.frame}
                onMove={dbg.act}
                onIndex={dbg.setStep}
                onFrame={dbg.setFrame}
                showFiles={Object.keys(files).length > 1}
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
                          if (on) void debug(lastDebug.current, { at: dbg.step, memory: true });
                        },
                      },
                    })}
                onWatches={(list) => {
                  watches.set(list);
                  if (live.ui) live.ui.onWatches(list);
                  else void debug(lastDebug.current, { watches: list, at: dbg.step });
                }}
              />
            </section>
          ) : (
            <>
              {live.active && live.ui && !live.compileOutput && (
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
              {canDebug && <Breakpoints list={dbg.breakpoints} onClear={dbg.clearBreakpoints} files={Object.keys(files).length > 1} onEdit={editBreakpoint} />}
              {safety.pref.on && <SafetyPanel s={safety} onJump={(file, line, column) => setJump({ file, line, column, nonce: Date.now() })} />}
              <ResultsPanel
              result={result}
              kind={kind}
              busy={busy}
              busyText={recordingText(debugging)}
              stepView={steps.length > 0 ? { steps, active: stepSel, done: doneSteps, onSelect: selectStep } : undefined}
              error={error}
              declaredTiers={declared}
              onJump={onJump}
              onExplain={hasTutorKey ? explainError : undefined}
              onDebugTest={canDebug && meta.grader !== "variants" ? (name) => void debug(name) : undefined}
            />
            </>
          )}
        </div>
      </section>
    </main>
  );
}
