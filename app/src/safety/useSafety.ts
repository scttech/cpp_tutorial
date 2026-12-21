import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { combine, engineFindings, engineRequest, patternFindings } from "../../../code-safety/src/index.ts";
import type { Finding, StandardId } from "../../../code-safety/src/index.ts";
import { runner, RunnerError } from "../runner";
import type { EngineFinding } from "../runner";
import { AUTO_PAUSE_MS, PATTERN_DEBOUNCE_MS, autoDelay, fresh, parsePref, sameFiles } from "./model";
import type { SafetyPref } from "./model";

const KEY = "zth.safety";

function save(p: SafetyPref) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable: the choice lasts until the page is closed */
  }
}

interface Engine {
  raw: EngineFinding[];
  files: Record<string, string>;
  standards: StandardId[];
  when: string;
  tools: Record<string, "ok" | "timeout">;
  total: number;
}

export interface Safety {
  pref: SafetyPref;
  setOn(on: boolean): void;
  setAuto(auto: boolean): void;
  setStandards(s: StandardId[]): void;
  /** Pattern findings (instant) and the engines' findings, merged. */
  findings: Finding[];
  /** The engines (clang-tidy, cppcheck) can run: the Docker runner. */
  available: boolean;
  running: boolean;
  error: string | null;
  /** What was analysed, as the report needs it. */
  engine: { when: string; tools: Record<string, "ok" | "timeout">; incomplete: boolean; total: number } | null;
  /** The code or the standards changed since the engines last ran. */
  outdated: boolean;
  analyze(): void;
  /** Files the pattern findings were made from. */
  files: Record<string, string>;
}

/** Static analysis of the learner's files. The patterns run in the browser as they type; clang-tidy and cppcheck run in the
 *  Docker runner on request, and by themselves after a pause in typing (but not more often than every few seconds). */
export function useSafety(files: Record<string, string>, flags: string[], only?: readonly string[]): Safety {
  const [pref, setPref] = useState<SafetyPref>(() => {
    try {
      return parsePref(localStorage.getItem(KEY));
    } catch {
      return parsePref(null);
    }
  });
  const update = (next: SafetyPref) => {
    setPref(next);
    save(next);
  };
  const available = runner.capabilities.has("analysis");

  // the files, once typing pauses
  const [settled, setSettled] = useState(files);
  useEffect(() => {
    if (sameFiles(files, settled)) return;
    const t = setTimeout(() => setSettled(files), PATTERN_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [files, settled]);

  const [engine, setEngine] = useState<Engine | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastRunAt = useRef(0);
  const latest = useRef({ files, flags, pref });
  latest.current = { files, flags, pref };

  const analyze = useCallback(() => {
    if (!runner.capabilities.has("analysis") || abortRef.current) return;
    const { files: f, flags: fl, pref: p } = latest.current;
    const ctl = new AbortController();
    abortRef.current = ctl;
    lastRunAt.current = Date.now();
    setRunning(true);
    setError(null);
    void (async () => {
      try {
        const res = await runner.run({ mode: "analyze", userFiles: f, testFiles: {}, flags: fl, analysis: engineRequest(p.standards), limits: { wallMs: 5000, memoryMb: 512 } }, ctl.signal);
        if (!res.analysis) throw new RunnerError("The runner did not return an analysis. Is it up to date? (docker compose --profile build-only build, then docker compose up -d)", "failed");
        setEngine({ raw: res.analysis.findings, files: f, standards: p.standards, when: new Date().toISOString(), tools: res.analysis.tools, total: res.analysis.total });
      } catch (e) {
        if (!(e instanceof DOMException && e.name === "AbortError")) setError(e instanceof RunnerError ? e.message : `Unexpected error: ${String(e)}`);
      } finally {
        abortRef.current = null;
        setRunning(false);
      }
    })();
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  const sameStandards = engine !== null && engine.standards.length === pref.standards.length && engine.standards.every((s) => pref.standards.includes(s));
  const outdated = !engine || !sameStandards || !sameFiles(engine.files, files);

  // by itself, after a pause in typing
  const hasCode = Object.values(files).some((t) => t.trim() !== "");
  useEffect(() => {
    const delay = autoDelay({ on: pref.on, auto: pref.auto, available, busy: running, dirty: outdated, hasCode, lastRunAt: lastRunAt.current, now: Date.now() });
    if (delay === null) return;
    const t = setTimeout(analyze, delay);
    return () => clearTimeout(t);
  }, [pref.on, pref.auto, available, running, outdated, hasCode, files, analyze]);

  // `only`: the files the learner writes (a lesson also has provided files that the tools need to see but nobody should be told off for)
  const mine = (list: readonly Finding[]) => (only ? list.filter((f) => only.includes(f.file)) : [...list]);
  const patterns = useMemo(() => {
    if (!pref.on) return [];
    const own = only ? Object.fromEntries(Object.entries(settled).filter(([n]) => only.includes(n))) : settled;
    return patternFindings(own, pref.standards);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pref.on, settled, pref.standards, only?.join("\0")]);
  const engineOut = useMemo(() => (engine && pref.on ? engineFindings(engine.raw, engine.files, pref.standards) : null), [engine, pref.on, pref.standards]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const findings = useMemo(() => combine(patterns, mine(fresh(engineOut?.findings ?? [], engine?.files ?? {}, settled))), [patterns, engineOut, engine, settled, only?.join("\0")]);

  return {
    pref,
    setOn: (on) => update({ ...pref, on }),
    setAuto: (auto) => update({ ...pref, auto }),
    setStandards: (standards) => update({ ...pref, standards: standards.length > 0 ? standards : pref.standards }),
    findings,
    available,
    running,
    error,
    engine: engine ? { when: engine.when, tools: engine.tools, incomplete: engineOut?.incomplete ?? false, total: engine.total } : null,
    outdated,
    analyze,
    files: settled,
  };
}

export { AUTO_PAUSE_MS };
