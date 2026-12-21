import { useId, useState } from "react";
import { PRESETS, STANDARDS, coverage, evidenceReport, isTop25, ruleUrl, standard } from "../../../code-safety/src/index.ts";
import type { Finding, RuleStandardId, StandardId } from "../../../code-safety/src/index.ts";
import { group } from "./model";
import type { Safety } from "./useSafety";

const WHEN = (iso: string) => new Date(iso).toLocaleTimeString();

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Chips({ f }: { f: Finding }) {
  return (
    <span className="sf-chips">
      {f.cwe.map((c) => (
        <a key={c} className={`sf-chip cwe${isTop25(c) ? " top" : ""}`} href={ruleUrl("cwe", String(c))} target="_blank" rel="noreferrer" title={isTop25(c) ? `CWE-${c}, on the CWE Top 25 list` : `CWE-${c}`}>
          CWE-{c}
          {isTop25(c) && <span aria-hidden="true"> ★</span>}
          {isTop25(c) && <span className="sr"> (Top 25)</span>}
        </a>
      ))}
      {(Object.entries(f.refs) as [Exclude<RuleStandardId, "cwe">, { id: string; related: boolean }[]][]).flatMap(([std, rs]) =>
        rs.map((r) => (
          <a key={std + r.id} className={`sf-chip${r.related ? " related" : ""}`} href={ruleUrl(std, r.id)} target="_blank" rel="noreferrer" title={`${standard(std).name} ${r.id}${r.related ? " (related, not an exact match)" : ""}`}>
            <span className="sr">{standard(std).name} </span>
            {std === "cert" || std === "autosar" ? "" : std === "misra-c" ? "MISRA C " : std === "misra-cpp-2008" ? "MISRA C++:2008 " : "MISRA C++:2023 "}
            {r.id}
            {r.related && <span aria-hidden="true">~</span>}
            {r.related && <span className="sr"> (related)</span>}
          </a>
        )),
      )}
    </span>
  );
}

/** The Safety panel: standards, the Analyze button, and the findings (click one to jump to it). */
export function SafetyPanel({ s, onJump }: { s: Safety; onJump(file: string, line: number, column: number): void }) {
  const id = useId();
  const [open, setOpen] = useState<string | null>(null);
  const groups = group(s.findings);
  const noteId = `${id}-note`;
  const toggle = (std: StandardId) => s.setStandards(s.pref.standards.includes(std) ? s.pref.standards.filter((x) => x !== std) : [...s.pref.standards, std]);
  const preset = PRESETS.find((p) => p.standards.length === s.pref.standards.length && p.standards.every((x) => s.pref.standards.includes(x)));
  const multi = Object.keys(s.files).length > 1;

  const exportReport = () =>
    download(
      `safety-report-${new Date().toISOString().slice(0, 10)}.md`,
      evidenceReport({
        files: s.files,
        findings: s.findings,
        standards: s.pref.standards,
        ran: { patterns: true, clangTidy: !!s.engine && s.engine.tools["clang-tidy"] === "ok", cppcheck: !!s.engine && s.engine.tools["cppcheck"] === "ok" },
        when: new Date().toISOString(),
        incomplete: s.engine?.incomplete ?? false,
      }),
    );

  return (
    <section className="sf" aria-label="Safety and security checks">
      <div className="sf-bar">
        <h3 className="sf-title">Safety check</h3>
        <label className="pg-opt">
          <span className="sr">Standards</span>
          <select
            value={preset?.id ?? "custom"}
            aria-label="Standards to check against"
            onChange={(e) => {
              const p = PRESETS.find((x) => x.id === e.target.value);
              if (p) s.setStandards(p.standards);
            }}
          >
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
            {!preset && <option value="custom">Custom selection</option>}
          </select>
        </label>
        <span className="spacer" />
        {s.available ? (
          <>
            <label className="sf-auto" title="After a pause in typing, run clang-tidy and cppcheck (at most every few seconds)">
              <input type="checkbox" checked={s.pref.auto} onChange={(e) => s.setAuto(e.target.checked)} /> Check as I type
            </label>
            <button className="btn" type="button" onClick={s.analyze} disabled={s.running} title="Run clang-tidy and cppcheck on the code now">
              {s.running ? "Analysing…" : "Analyze"}
            </button>
          </>
        ) : (
          <span className="muted small" title="clang-tidy and cppcheck run in the Docker runner">
            Quick checks only (the Docker runner adds clang-tidy and cppcheck)
          </span>
        )}
        <button className="btn" type="button" onClick={exportReport} title="Download a Markdown evidence report: what was checked, what was found, and how it maps to DO-178C review objectives">
          Export report
        </button>
      </div>
      <details className="sf-std">
        <summary>Standards ({s.pref.standards.length})</summary>
        <div className="sf-stdlist">
          {STANDARDS.map((st) => (
            <label key={st.id} title={st.note}>
              <input type="checkbox" checked={s.pref.standards.includes(st.id)} onChange={() => toggle(st.id)} /> {st.name}
            </label>
          ))}
        </div>
        <ul className="sf-cov small muted">
          {coverage(s.pref.standards).map((c) => (
            <li key={c.standard}>
              {standard(c.standard).name}: {c.standard === "cwe" ? `${c.cwes} weakness ids` : `${c.exact} rules, ${c.related} related`} checked. {standard(c.standard).edition}.
            </li>
          ))}
        </ul>
      </details>
      <p className="muted small" id={noteId}>
        {s.running
          ? "Analysing with clang-tidy and cppcheck…"
          : s.engine
            ? `Engines ran at ${WHEN(s.engine.when)}${s.outdated ? " (the code has changed since, so only the quick checks are current)" : ""}.`
            : s.available
              ? "Quick checks are live. Press Analyze for the full check."
              : "Quick checks are live."}
        {s.engine?.incomplete && " The code does not compile cleanly, so the tools may have seen only part of it."}
        {s.engine && Object.entries(s.engine.tools).some(([, v]) => v === "timeout") && " A tool ran out of time."}
        {s.engine && s.engine.total > 300 && " Only the first 300 engine findings are shown."}
      </p>
      {s.error && (
        <p className="banner error" role="alert">
          {s.error}
        </p>
      )}
      <p className="muted small" role="status">
        {s.findings.length === 0
          ? "No findings from the checks that ran. That is not a statement that the code is safe or compliant with any standard."
          : `${s.findings.length} finding${s.findings.length === 1 ? "" : "s"}.`}
      </p>
      {groups.map((g) => (
        <div key={g.severity}>
          <h4 className={`sf-sev ${g.severity}`}>
            {g.label} ({g.items.length})
          </h4>
          <ul className="sf-list">
            {g.items.map((f) => (
              <li key={f.id} className="sf-item">
                <button className="sf-go" type="button" onClick={() => onJump(f.file, f.line, f.column)} aria-describedby={noteId}>
                  <code className="loc">{multi ? `${f.file}:` : "line "}{f.line}</code>
                  <span className="sf-text">
                    <b>{f.title}</b>
                    {f.message !== f.title && <span className="sf-msg"> {f.message}</span>}
                  </span>
                </button>
                <Chips f={f} />
                <button className="sf-more" type="button" aria-expanded={open === f.id} onClick={() => setOpen(open === f.id ? null : f.id)}>
                  {open === f.id ? "Hide" : "Why and how to fix"}
                  <span className="sr"> for {f.title}</span>
                </button>
                {open === f.id && (
                  <div className="sf-why">
                    <p>
                      <b>Why it matters.</b> {f.why}
                    </p>
                    <p>
                      <b>What to do.</b> {f.fix}
                    </p>
                    <p className="muted small">Found by {f.sources.join(", ")}.</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
