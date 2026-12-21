# code-safety

Static-analysis findings for C and C++, mapped onto safety and security standards. Pure TypeScript and data: it knows nothing
about the course app, the runner or a browser, so it can be lifted out into its own tool.

## What it does

- **A rule catalog** (`src/catalog.ts`): about 55 hazards (buffer overflow, use after free, uninitialised reads, command
  injection, weak randomness, C-style casts, `goto`, unused values, ...). Each has our own title, why and fix text, a severity,
  CWE ids, rule ids in each standard, and the checks that detect it.
- **Instant checks** (`src/analyze.ts`, `patternFindings`): patterns over the source with comments and string contents blanked.
  They run anywhere, in a browser too, with no tools.
- **Engine findings** (`engineFindings`): clang-tidy and cppcheck results (run elsewhere, e.g. the runner's `analyze` mode) are
  mapped onto the same topics. `engineRequest(standards)` says which checks to run for a selection of standards.
- **`combine`** merges both: the same hazard on the same line is one finding naming every tool that reported it.
- **An evidence report** (`evidenceReport`): Markdown with the findings, the standards and editions, a source fingerprint, how
  the findings bear on the DO-178C source-code review objectives (section 6.3.4, Table A-5), and the limits below.

```ts
import { patternFindings, engineFindings, combine, engineRequest, evidenceReport } from "code-safety";
const standards = ["cwe", "cert"];
const quick = patternFindings({ "main.cpp": source }, standards);
// ... run clang-tidy / cppcheck with engineRequest(standards), then:
const all = combine(quick, engineFindings(rawFindings, files, standards).findings);
```

## Standards

| Id | What | Edition the ids were written against |
|---|---|---|
| `cwe` | CWE weakness ids; those on the Top 25 are marked | CWE Top 25, 2025 list (published 2025-12-10). Check cwe.mitre.org for a newer list |
| `cert` | SEI CERT C and C++ | 2016 editions |
| `misra-cpp-2023` | MISRA C++:2023 | |
| `autosar` | AUTOSAR C++14 guidelines (`M` rules are MISRA C++:2008 adopted unchanged) | |
| `misra-c` | MISRA C:2023 and C:2025 (numbers carried over from C:2012) | |
| `misra-cpp-2008` | MISRA C++:2008 | |
| `do-178c` | DO-178C and DO-330: evidence mapping only (see below) | |

## Limits (read this before relying on it)

- **Partial coverage.** Most rules in every standard need a human, a design view or whole-program analysis, and are not
  checked. A result with no findings is not a statement of compliance, and the UI and the report say so.
- **No rule text.** MISRA, AUTOSAR and CERT texts are copyrighted. The catalog holds ids, our own wording, and links
  (the CERT and CWE pages are public; MISRA and AUTOSAR link to the publisher).
- **The id mapping is not audited.** It was written from the published numbering, without the licensed documents to hand.
  A mapping marked *related* (`~` in the catalog) means the same hazard, not the same check. Have someone who holds the
  standards review `src/catalog.ts` before the output is used for anything that matters.
- **MISRA C:2025** additions and rewordings are not mapped; the C numbers are the long-standing ones.
- **DO-178C and DO-330 are process standards.** They have no code rules to check. The report maps findings to the source-code
  review objectives (6.3.4.c verifiable, .d conforms to standards, .f accurate and consistent) and states that the tool is **not
  qualified**. For reference only: a verification tool that cannot insert errors is criterion 3, which needs TQL-5 at software
  levels A to D. Confirm with your certification liaison.
- **Code that does not compile** is only partly analysed by clang-tidy; the result says so (`incomplete`).
- **Unknown cppcheck results**: an `error`-severity result the catalog does not know is kept (with cppcheck's own CWE);
  other unknown results are dropped as noise.

## Adding a topic

Add an entry to `TOPICS` in `src/catalog.ts` and run `npm test`. A check name may appear in one topic only. In the course
repo, `runner-service/test/integration/analyze.test.ts` also fails if a clang-tidy check or cppcheck id named here does not
exist in the sandbox image, so a renamed check cannot silently stop finding things.

## Develop

```bash
npm install     # .npmrc sets legacy-peer-deps (npm trips over a peer set otherwise)
npm run typecheck
npm test
```
