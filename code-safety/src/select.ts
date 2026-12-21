import { TOPICS } from "./catalog.ts";
import type { StandardId, Topic } from "./types.ts";

/** A profile is just the set of standards the learner (or tool user) wants to be held to. */
export const DEFAULT_STANDARDS: StandardId[] = ["cwe", "cert"];

export interface Preset {
  id: string;
  label: string;
  standards: StandardId[];
}

export const PRESETS: readonly Preset[] = [
  { id: "security", label: "Security and bugs (CWE, CERT)", standards: ["cwe", "cert"] },
  { id: "misra-cpp-2023", label: "MISRA C++:2023 and AUTOSAR C++14", standards: ["misra-cpp-2023", "autosar"] },
  { id: "misra-legacy", label: "MISRA C:2023/2025 and MISRA C++:2008", standards: ["misra-c", "misra-cpp-2008"] },
  { id: "avionics", label: "DO-178C evidence (everything)", standards: ["cwe", "cert", "misra-cpp-2023", "autosar", "misra-c", "misra-cpp-2008", "do-178c"] },
];

/** The topics a selection of standards is about: those with a rule (or, for CWE, a weakness id) in any selected standard. DO-178C selects them all. */
export function topicsFor(standards: readonly StandardId[]): Topic[] {
  const s = new Set(standards);
  if (s.has("do-178c")) return [...TOPICS];
  return TOPICS.filter((t) => (s.has("cwe") && t.cwe.length > 0) || (Object.keys(t.refs) as (keyof Topic["refs"])[]).some((k) => s.has(k)));
}

/** What the engines in the sandbox should run for a selection. */
export function engineRequest(standards: readonly StandardId[]): { tidy: string[]; cppcheck: boolean } {
  const topics = topicsFor(standards);
  const tidy = new Set<string>();
  let cppcheck = false;
  for (const t of topics)
    for (const d of t.detect) {
      if (d.tool === "clang-tidy") tidy.add(d.check);
      else cppcheck = true;
    }
  return { tidy: [...tidy].sort(), cppcheck };
}
