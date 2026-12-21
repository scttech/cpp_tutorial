import type { RuleRef, RuleStandardId, Standard, StandardId } from "./types.ts";

// Every standard the module can cross-reference. We ship ids and links only: MISRA, AUTOSAR and CERT rule texts are
// copyrighted, so the wording the user reads is ours and the official text is one click away (or, for MISRA, behind a purchase).

export const CWE_TOP25_EDITION = "CWE Top 25 (2025 list, published 2025-12-10)";

export const STANDARDS: readonly Standard[] = [
  {
    id: "cwe",
    name: "CWE Top 25",
    edition: CWE_TOP25_EDITION,
    url: "https://cwe.mitre.org/top25/archive/2025/2025_cwe_top25.html",
    note: "Weakness classes, not rules. A finding lists the CWE ids it falls under; those on the Top 25 list are marked.",
  },
  {
    id: "cert",
    name: "SEI CERT C and C++",
    edition: "CERT C (2016 edition) and CERT C++ (2016 edition)",
    url: "https://wiki.sei.cmu.edu/confluence/display/seccode/SEI+CERT+Coding+Standards",
    note: "Rule ids link to the public SEI wiki.",
  },
  {
    id: "misra-cpp-2023",
    name: "MISRA C++:2023",
    edition: "MISRA C++:2023",
    url: "https://misra.org.uk/misra-cpp2023-released-including-the-ability-to-claim-compliance/",
    note: "The rule text is licensed from MISRA. Only ids are shown; check each against your copy.",
  },
  {
    id: "autosar",
    name: "AUTOSAR C++14",
    edition: "AUTOSAR C++14 Coding Guidelines",
    url: "https://www.autosar.org/fileadmin/standards/R22-11/AP/AUTOSAR_RS_CPP14Guidelines.pdf",
    note: "Rules prefixed M are MISRA C++:2008 rules adopted unchanged.",
  },
  {
    id: "misra-c",
    name: "MISRA C:2023 / C:2025",
    edition: "MISRA C:2023 and MISRA C:2025 (rule numbers carried over from MISRA C:2012)",
    url: "https://misra.org.uk/publications/",
    note: "Applies to the C subset of a program. The numbers shown are the long-standing ones; rules added or reworded in C:2025 are not mapped yet.",
  },
  {
    id: "misra-cpp-2008",
    name: "MISRA C++:2008",
    edition: "MISRA C++:2008",
    url: "https://misra.org.uk/publications/",
    note: "Superseded by MISRA C++:2023, still widely used on existing projects.",
  },
  {
    id: "do-178c",
    name: "DO-178C / DO-330",
    edition: "RTCA DO-178C (software) and DO-330 (tool qualification)",
    url: "https://www.rtca.org/do-178/",
    note: "Process standards: they define objectives and evidence, not code rules. Findings are mapped to the source-code review objectives of section 6.3.4.",
  },
];

export const STANDARD_IDS: StandardId[] = STANDARDS.map((s) => s.id);

export function standard(id: StandardId): Standard {
  const s = STANDARDS.find((x) => x.id === id);
  if (!s) throw new Error("unknown standard " + id);
  return s;
}

/** Link to a rule's official page, where one is public. */
export function ruleUrl(std: RuleStandardId, id: string): string {
  switch (std) {
    case "cwe":
      return `https://cwe.mitre.org/data/definitions/${id.replace(/^CWE-/, "")}.html`;
    case "cert":
      return `https://wiki.sei.cmu.edu/confluence/display/${id.endsWith("-CPP") ? "cplusplus" : "c"}/${id}`;
    case "autosar":
      return standard("autosar").url;
    default:
      return standard(std).url;
  }
}

/** The ids of the official 2025 CWE Top 25 (rank order). */
export const CWE_TOP25: readonly number[] = [
  79, 89, 352, 862, 787, 22, 416, 125, 78, 94, 120, 434, 476, 121, 502, 122, 863, 20, 284, 200, 306, 918, 77, 639, 770,
];

export const isTop25 = (cwe: number): boolean => CWE_TOP25.includes(cwe);

/** "~M5-0-15" is a related (looser) reference, "M5-0-15" an exact one. */
export function refs(...ids: string[]): RuleRef[] {
  return ids.map((s) => (s.startsWith("~") ? { id: s.slice(1), related: true } : { id: s, related: false }));
}

/** Source-code review objectives of DO-178C section 6.3.4 (Table A-5, objectives 3, 4 and 6). */
export const OBJECTIVES = {
  c: { section: "6.3.4.c", tableA5: 3, title: "Source code is verifiable" },
  d: { section: "6.3.4.d", tableA5: 4, title: "Source code conforms to the coding standards" },
  f: { section: "6.3.4.f", tableA5: 6, title: "Source code is accurate and consistent" },
} as const;
