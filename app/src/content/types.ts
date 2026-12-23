import type { AnalyzerSpec, Capability, Lib, Tier } from "../runner/types";
import type { Gotcha } from "./gotchas";

export type LessonType = "lesson" | "challenge" | "capstone" | "test-out" | "debug";

/**
 * One step of a lesson that has several tasks. The student works on one step at a time: its part of lesson.md is shown, and
 * Run Tests reports on its tests first. Every step is still graded by the one test run, and the lesson is still one lesson
 * (one id, one saved solution, tiers for the whole lesson). See content/AUTHORING.md.
 */
export interface StepMeta {
  /** kebab-case; the `<!-- step: id -->` line in lesson.md that starts this step's text. */
  id: string;
  title: string;
  /** The step's tests are the hidden tests whose name starts with this text (for example "mean:"). */
  tests: string;
  /** The files the editor shows on this step (the others stay in the project, hidden). Without it the step shows every file. */
  files?: string[];
}

export interface LessonMeta {
  id: string;
  title: string;
  module: string;
  type: LessonType;
  estimatedMinutes?: number;
  concepts?: string[];
  prerequisites?: string[];
  files: { editable: string[]; readonly?: string[] };
  flags?: string[];
  /** Test frameworks linked into the build (also for plain Run). Lessons using them declare `requires: [testing-tools]`. */
  libs?: Lib[];
  /** Run after the build in Run Tests: clang-tidy, cppcheck, clang-format over the learner's files. */
  analyzers?: AnalyzerSpec[];
  /** "variants": Run Tests grades the learner's own tests against the correct code and hidden buggy variants (tests/grade.json). */
  grader?: "variants";
  limits?: { wallMs?: number; memoryMb?: number };
  requires?: Capability[];
  tiers: Record<Tier, boolean>;
  /** A lesson with several tasks is cut into steps, shown one at a time. Without this the lesson is one page, as before. */
  steps?: StepMeta[];
  gotchas?: string[];
  starterBroken?: boolean;
}

export interface HintLevel {
  level: number;
  text: string;
}

export interface Lesson {
  meta: LessonMeta;
  order: number;
  lessonMd: string;
  fastMd: string;
  hints: HintLevel[];
  /** The "C++ gotchas" panel: lesson.yaml's gotcha ids, explained by gotchas.yaml. */
  gotchas: Gotcha[];
  starter: Record<string, string>;
  /** Hidden tests / reference solution are separate chunks, fetched only when needed. */
  loadTests(): Promise<Record<string, string>>;
  loadSolution(): Promise<Record<string, string>>;
}

export interface Module {
  id: string;
  title: string;
  summary?: string;
  order: number;
  /** "core" for the course itself; a domain challenge track has its own value (games, finance, ...). */
  track?: string;
  /** For a domain track: which core modules to finish first (shown as a recommendation, never enforced). */
  recommends?: string;
  /** Content is still being written: finishing the lessons that exist does not complete the module. */
  inProgress?: boolean;
  lessons: Lesson[];
}
