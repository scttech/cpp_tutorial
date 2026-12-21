// The Runner abstraction (spec section 2.2). The UI only ever talks to this interface, so the
// server-backed runner and the in-browser WASM runner are interchangeable.
// Keep in sync with runner-service/src/types.ts.

/** "testing-tools": the test frameworks (GoogleTest, Catch2) and analyzers (clang-tidy, cppcheck, clang-format) in the Docker image.
 *  "debugger": mode "debug", the step-through debugger of the Playground and the lessons (gdb in the Docker image).
 *  "analysis": mode "analyze", the static analysis behind the Safety panel (clang-tidy and cppcheck in the Docker image). */
export type Capability = "exceptions" | "threads" | "sanitizers" | "testing-tools" | "debugger" | "analysis";
export type Tier = "works" | "robust" | "fast" | "clean";

export interface RunLimits {
  wallMs: number;
  memoryMb: number;
  maxOutputBytes: number;
}

export type Lib = "gtest" | "gmock" | "catch2" | "doctest";

/** A tool that checks the learner's files after the build (Docker runner only). */
export interface AnalyzerSpec {
  tool: "clang-tidy" | "cppcheck" | "clang-format";
  files: string[];
  checks?: string;
  config?: string;
}

export interface RunRequest {
  /** "grade": the learner's own tests are run against the correct code and hidden buggy variants (Docker runner only).
   *  "debug": the run is recorded line by line for the debugger (Docker runner only; built with -g -O0, no sanitizers). */
  mode: "run" | "test" | "grade" | "debug" | "analyze";
  userFiles: Record<string, string>;
  testFiles: Record<string, string>;
  flags: string[];
  libs?: Lib[];
  analyzers?: AnalyzerSpec[];
  stdin?: string;
  limits: Partial<RunLimits>;
  /** Mode "analyze": the checks to run (see code-safety's engineRequest). Nothing is compiled or run. */
  analysis?: { tidy: string[]; cppcheck: boolean };
  /** Mode "debug": record this one test of testFiles (by its name, as the results list it) instead of main(). */
  debugTest?: string;
  /** Mode "debug": expressions the debugger evaluates at every step (at most 8; see debugger/watch.ts for what is allowed). */
  watches?: string[];
  /** Mode "debug": conditional breakpoints; each is checked when the program arrives at its file and line. */
  conditions?: BreakCondition[];
  /** Mode "debug": also record where every value lives (address, size, region) and its bytes, for the memory view. */
  memory?: boolean;
}

export interface BreakCondition {
  file: string;
  line: number;
  expr: string;
}

export interface CompileDiagnostic {
  severity: "error" | "warning" | "note";
  file: string;
  /** 1-based; 0 means "no line" (linker errors). */
  line: number;
  column: number;
  message: string;
  /** Plain-language explanation, added client-side from content/diagnostics/friendly.yaml. */
  friendly?: string;
  friendlyLesson?: string;
  ruleId?: string;
}

export interface TestResult {
  name: string;
  status: "pass" | "fail" | "error" | "timeout";
  message?: string;
  durationMs?: number;
  tier?: Tier;
  /** "runner": made by the runner (an analyzer, a grading check), not a test that the debugger can run. */
  source?: "runner";
}

/** One line of a sanitizer stack trace (only frames in the learner's own files are kept). */
export interface ReportFrame {
  function: string;
  file: string;
  line: number;
  column: number;
  user: boolean;
}

/** What a sanitizer found while the program ran (Docker runner, builds with -fsanitize only). */
export interface RuntimeReport {
  tool: "AddressSanitizer" | "LeakSanitizer" | "ThreadSanitizer" | "UndefinedBehaviorSanitizer";
  kind: string;
  /** e.g. "AddressSanitizer: heap-use-after-free": what the friendly rules match. */
  summary: string;
  access?: string;
  location?: { file: string; line: number; column: number; function: string };
  frames: ReportFrame[];
  freedAt?: ReportFrame;
  allocatedAt?: ReportFrame;
  /** ThreadSanitizer: the OTHER access of a data race (or the second lock acquisition of a lock-order inversion). */
  previousAt?: ReportFrame;
  /** ThreadSanitizer data race: what the other access was, e.g. "WRITE of size 4". */
  previousAccess?: string;
}

export interface EngineFinding {
  tool: "clang-tidy" | "cppcheck";
  check: string;
  file: string;
  line: number;
  column: number;
  severity: "error" | "warning";
  message: string;
  cwe?: number;
}

export interface RunResult {
  compiled: boolean;
  diagnostics: CompileDiagnostic[];
  compileOutput: string;
  stdout: string;
  stderr: string;
  tests: TestResult[];
  exitCode: number | null;
  signal: string | null;
  timedOut: boolean;
  /** Set when a sanitizer reported a problem. */
  report?: RuntimeReport;
  /** Mode "debug": the run recorded line by line. */
  trace?: DebugTrace;
  /** Mode "analyze": what clang-tidy and cppcheck reported. */
  analysis?: { findings: EngineFinding[]; total: number; tools: Record<string, "ok" | "timeout"> };
  timings: { compileMs: number; runMs: number };
}

// ---- the debugger's recording (mode "debug"; written by runner-image/zth-trace.py, checked by runner-service/src/trace.ts) ----

/** A value: its text, and what it contains (container elements, struct fields, the target of a pointer). */
export interface DebugValue {
  v: string;
  c?: [name: string, value: DebugValue][];
  /** Elements not recorded (containers show their first 50). */
  more?: number;
  /** A watch expression that could not be evaluated: v is the debugger's message. */
  x?: boolean;
  /** With the memory view on: where the value lives. a: its address ("0x7ffe..."), z: its size in bytes, r: the region of memory,
   *  b: its bytes in memory order, as hex (up to 64 bytes). */
  a?: string;
  z?: number;
  r?: "stack" | "heap" | "global" | "lib";
  b?: string;
}

/** A variable: its name, its type as written, and its value (an index into DebugTrace.values). */
export type DebugVar = [name: string, type: string, value: number];

export interface DebugFrame {
  fn: string;
  file: string;
  line: number;
  /** null for frames too deep in the stack to record. */
  vars: DebugVar[] | null;
}

export interface DebugStep {
  /** The call stack, newest frame first (indexes into frames; at most the newest 64). */
  s: number[];
  /** The real depth of the stack. */
  d: number;
  /** The global variables (an index into globals), or -1 for none. */
  g: number;
  /** How much of stdout and stderr had been written: offsets into RunResult.stdout and .stderr. */
  o: number;
  e: number;
  /** The watch expressions' values at this step (an index into DebugTrace.watchSets); absent when nothing is watched. */
  w?: number;
  /** The conditional breakpoints (indexes into DebugTrace.conditions) whose condition holds at this step; absent when none does. */
  c?: number[];
}

export type DebugEnd = { reason: "exited" | "signal" | "steps" | "size" | "time" | "error"; exitCode?: number; signal?: string; message?: string };

export interface DebugTrace {
  steps: DebugStep[];
  frames: DebugFrame[];
  globals: DebugVar[][];
  values: DebugValue[];
  /** The expressions that were watched; watchSets holds, for each distinct set of results, one [type, value] per expression. */
  watches?: string[];
  watchSets?: [type: string, value: number][][];
  /** The conditional breakpoints as asked for, and for each why its condition could not be evaluated (null: it could). */
  conditions?: BreakCondition[];
  conditionErrors?: (string | null)[];
  /** The recording has addresses, sizes, regions and bytes (see DebugValue). */
  memory?: boolean;
  /** Why the recording ends: the program exited or crashed, or a limit (steps, size, time) was reached. */
  end: DebugEnd;
}

export interface WarmUpProgress {
  loaded: number;
  /** 0 when the server did not say how large the download is. */
  total: number;
}

export interface Runner {
  readonly id: string;
  readonly label: string;
  /** What this runner can execute. Lessons that need more are shown as "server needed". */
  readonly capabilities: ReadonlySet<Capability>;
  run(req: RunRequest, signal?: AbortSignal): Promise<RunResult>;
  /** Resolves true if the runner is reachable and ready. */
  health(): Promise<boolean>;
  /** Live debugging (a program kept running under gdb, stepped from the browser): the WebSocket address, and whether this runner
   *  offers it (asked of the service, so a runner without it, or with it turned off, hides the button). Docker runner only. */
  readonly liveUrl?: string;
  liveAvailable?(): Promise<boolean>;
  /** Fetch whatever the runner needs ahead of the first Run (the in-browser compiler is ~90 MB). */
  warmUp?(onProgress?: (p: WarmUpProgress) => void): Promise<void>;
}

export class RunnerError extends Error {
  readonly kind: "unreachable" | "busy" | "rejected" | "failed";

  constructor(message: string, kind: "unreachable" | "busy" | "rejected" | "failed") {
    super(message);
    this.kind = kind;
  }
}
