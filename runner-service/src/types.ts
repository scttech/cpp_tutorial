// Wire types. These mirror the Runner interface in the project spec (section 2.2).

export interface RunLimits {
  wallMs: number;
  memoryMb: number;
  maxOutputBytes: number;
}

/** Test frameworks a job can link (doctest is header-only; the others are static libraries in the sandbox image). */
export type Lib = "gtest" | "gmock" | "catch2" | "doctest";

/** A tool that checks the learner's files after the build: findings become Problems and a "clean"-tier test result. */
export interface AnalyzerSpec {
  tool: "clang-tidy" | "cppcheck" | "clang-format";
  /** The files to check (names as in userFiles). */
  files: string[];
  /** clang-tidy only: a --checks list. */
  checks?: string;
  /** clang-tidy / clang-format: a configuration file among userFiles (e.g. a .clang-tidy kept under a visible name). */
  config?: string;
}

export interface RunRequest {
  userFiles: Record<string, string>;
  testFiles: Record<string, string>;
  flags: string[];
  libs: Lib[];
  analyzers: AnalyzerSpec[];
  stdin?: string;
  limits: RunLimits;
  /** Mode "debug": record this one test of testFiles (by name) instead of the program's main(). */
  debugTest?: string;
  /** Mode "debug": expressions evaluated at every step (see watch.ts). */
  watches?: string[];
  /** Mode "debug": conditional breakpoints: the expression is checked each time the program arrives at that file and line. */
  conditions?: BreakCondition[];
  /** Mode "debug": also record where every value lives (address, size, region) and its bytes, for the memory view. */
  memory?: boolean;
  /** Mode "analyze": the checks to run. */
  analysis?: AnalysisSpec;
}

/** Mode "analyze": which checks to run. Nothing is compiled or run; the findings come back in RunResult.analysis. */
export interface AnalysisSpec {
  /** clang-tidy check names (exact names, no wildcards). */
  tidy: string[];
  cppcheck: boolean;
}

/** One finding as an engine reported it, before the code-safety module maps it onto a rule. */
export interface EngineFinding {
  tool: "clang-tidy" | "cppcheck";
  /** The tool's own check or error id. */
  check: string;
  file: string;
  line: number;
  column: number;
  severity: "error" | "warning";
  message: string;
  /** cppcheck states a CWE number for most of its findings. */
  cwe?: number;
}

export interface AnalysisResult {
  findings: EngineFinding[];
  /** How many there were before the list was capped. */
  total: number;
  /** How each tool fared: it finished, or it ran out of time. */
  tools: Record<string, "ok" | "timeout">;
}

export interface BreakCondition {
  file: string;
  line: number;
  expr: string;
}

export interface CompileDiagnostic {
  severity: "error" | "warning" | "note";
  file: string;
  line: number;
  column: number;
  message: string;
  friendly?: string;
}

export interface TestResult {
  name: string;
  status: "pass" | "fail" | "error" | "timeout";
  message?: string;
  durationMs?: number;
  tier?: "works" | "robust" | "fast" | "clean";
  /** "runner": a result the runner made (an analyzer, a grading check), not a test that can be debugged. */
  source?: "runner";
}

/** One line of a sanitizer's stack trace. `user` is true for the learner's own files. */
export interface Frame {
  function: string;
  file: string;
  line: number;
  column: number;
  user: boolean;
}

/** What a sanitizer (AddressSanitizer, LeakSanitizer, UBSan, ThreadSanitizer) found, parsed from the program's stderr. */
export interface RuntimeReport {
  tool: "AddressSanitizer" | "LeakSanitizer" | "ThreadSanitizer" | "UndefinedBehaviorSanitizer";
  /** One lowercase word or phrase: heap-use-after-free, double-free, leak, signed-integer-overflow, ... */
  kind: string;
  /** e.g. "AddressSanitizer: heap-use-after-free": what the friendly rules match against. */
  summary: string;
  /** "READ of size 4" / "WRITE of size 8" for memory errors. */
  access?: string;
  /** The first frame in the learner's code (where it happened). */
  location?: { file: string; line: number; column: number; function: string };
  /** Learner-code frames of the failing stack, innermost first (at most 5). */
  frames: Frame[];
  /** Memory errors: where the block was freed and where it was allocated (learner code only). */
  freedAt?: Frame;
  allocatedAt?: Frame;
  /** ThreadSanitizer: the OTHER access of a data race (or the second lock acquisition of a lock-order inversion): learner code only. */
  previousAt?: Frame;
  /** ThreadSanitizer data race: what the other access was, e.g. "WRITE of size 4". */
  previousAccess?: string;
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
  metrics?: Record<string, number>;
  /** Set when a sanitizer reported a problem (only for jobs built with -fsanitize). */
  report?: RuntimeReport;
  /** Mode "debug": the run recorded line by line, for the debugger. stdout is then left as the program wrote it (the
   *  recording's offsets point into it), protocol lines included; tests holds the debugged test's result. */
  trace?: DebugTrace;
  /** Mode "analyze": what the static analysis tools found. */
  analysis?: AnalysisResult;
  timings: { compileMs: number; runMs: number };
}

/** A value in the debugger: its text, and what it contains (container elements, struct fields, the target of a pointer). */
export interface DebugValue {
  v: string;
  c?: [name: string, value: DebugValue][];
  /** Elements not recorded (containers show their first 50). */
  more?: number;
  /** A watch expression that could not be evaluated: v is gdb's message. */
  x?: boolean;
  /** With the memory view on: the address ("0x7ffe..."), the size in bytes, the region and the bytes (hex) of the value. */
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
  /** How much of stdout and stderr had been written (JavaScript string offsets). */
  o: number;
  e: number;
  /** The watch expressions' values at this step (an index into watchSets). */
  w?: number;
  /** The conditional breakpoints (indexes into DebugTrace.conditions) whose condition holds at this step. */
  c?: number[];
}

export interface DebugTrace {
  steps: DebugStep[];
  frames: DebugFrame[];
  globals: DebugVar[][];
  values: DebugValue[];
  /** The expressions that were watched, and for each distinct set of results one [type, value] per expression. */
  watches?: string[];
  watchSets?: [type: string, value: number][][];
  /** The conditional breakpoints as asked for, and for each why its condition could not be evaluated (null: it could). */
  conditions?: BreakCondition[];
  conditionErrors?: (string | null)[];
  /** The recording has addresses, sizes, regions and bytes (see DebugValue). */
  memory?: boolean;
  /** Why the recording ends: the program exited or crashed, or a limit (steps, size, time) was reached. */
  end: { reason: "exited" | "signal" | "steps" | "size" | "time" | "error"; exitCode?: number; signal?: string; message?: string };
}

/** What zth-run.py inside the sandbox prints (one JSON object). */
export interface SandboxOutput {
  compiled: boolean;
  compileOutput: string;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  signal: string | null;
  timedOut: boolean;
  compileMs: number;
  runMs: number;
  /** Mode "debug" only: unchecked until parseTrace. */
  trace?: unknown;
  /** Mode "analyze" only: unchecked until parseAnalysis. */
  analysis?: unknown;
  internalError?: string;
}

/** Anything that can execute a job; lets tests swap in a fake. */
export interface Sandbox {
  execute(job: SandboxJob): Promise<SandboxOutput>;
}

export interface SandboxJob {
  files: Record<string, string>;
  testFiles: Record<string, string>;
  flags: string[];
  stdin: string;
  mode: "run" | "test" | "grade" | "debug" | "analyze";
  libs: Lib[];
  analyzers: AnalyzerSpec[];
  limits: RunLimits;
  debugTest?: string;
  watches?: string[];
  conditions?: BreakCondition[];
  memory?: boolean;
  /** Mode "analyze": the checks to run. */
  analysis?: AnalysisSpec;
}
