import type { StepMeta } from "../content/types";

export const ALL_STEPS = "all";

interface Props {
  steps: readonly StepMeta[];
  /** The step on show, or ALL_STEPS for the whole lesson text. */
  active: string;
  /** Steps whose tests have all passed (now or in an earlier visit). */
  done: ReadonlySet<string>;
  onSelect(id: string): void;
}

/** The steps of a lesson as a row of buttons: the student may open any of them, in any order. Done steps say so in words, not by colour alone. */
export function StepNav({ steps, active, done, onSelect }: Props) {
  const n = steps.filter((s) => done.has(s.id)).length;
  return (
    <nav className="stepnav" aria-label="Steps of this lesson">
      <p className="stepnav-count" role="status">
        {n === steps.length ? "Every step is done" : `${n} of ${steps.length} steps done`}
      </p>
      <ol>
        {steps.map((s, i) => (
          <li key={s.id}>
            <button type="button" className={`step${active === s.id ? " on" : ""}${done.has(s.id) ? " done" : ""}`} aria-current={active === s.id ? "step" : undefined} onClick={() => onSelect(s.id)}>
              <span className="step-no" aria-hidden="true">
                {done.has(s.id) ? "✔" : i + 1}
              </span>
              <span className="step-title">{s.title}</span>
              <span className="sr">{done.has(s.id) ? " (done)" : ""}</span>
            </button>
          </li>
        ))}
        <li>
          <button type="button" className={`step all${active === ALL_STEPS ? " on" : ""}`} aria-current={active === ALL_STEPS ? "step" : undefined} onClick={() => onSelect(ALL_STEPS)}>
            <span className="step-title">Whole lesson</span>
          </button>
        </li>
      </ol>
    </nav>
  );
}
