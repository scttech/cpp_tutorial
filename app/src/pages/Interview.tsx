import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Markdown } from "../components/Markdown";
import { Tabs, panelProps } from "../components/Tabs";
import type { TabDef } from "../components/Tabs";
import { allLessons, getLesson } from "../content/loader";
import { behaviouralPrompts, openQuestions, openReviewId } from "../interview/content";
import type { OpenQuestion } from "../interview/content";
import { deckStats, INTERVIEW_SET_SIZE, practiceOrder } from "../interview/practice";
import { getState, markPractised, recordOpenAnswer, setInterviewNote, useAllProgress } from "../state/store";
import { localDate } from "../state/streak";
import { interviewCards, interviewDecks } from "../warmup/bank";
import { isDue } from "../warmup/schedule";
import type { Grade } from "../warmup/schedule";

type Tab = "quiz" | "open" | "behavioural" | "coding";
const TABS: TabDef<Tab>[] = [
  { id: "quiz", label: "Quiz" },
  { id: "open", label: "Say it out loud" },
  { id: "behavioural", label: "Behavioural" },
  { id: "coding", label: "Coding" },
];
const isTab = (v: string | null): v is Tab => TABS.some((t) => t.id === v);

/** The module that holds the coding-interview problems. */
export const CODING_MODULE = "domain.interview";

export function InterviewPage() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = isTab(params.get("tab")) ? (params.get("tab") as Tab) : "quiz";
  const setTab = (t: Tab) => setParams(t === "quiz" ? {} : { tab: t }, { replace: true });
  return (
    <main className="page interview">
      <h1>Interview prep</h1>
      <p className="muted">
        Computer science and C++ questions of the kind asked in technical interviews. Quiz cards you miss come back like warm-up cards
        {getState().settings.interviewDaily ? ", and they are mixed into the daily warm-up (you can turn that off in Settings)" : ""}.
      </p>
      <Tabs<Tab> prefix="iv" label="Interview prep" tabs={TABS} value={tab} onChange={setTab} />
      <div className="iv-body" {...panelProps("iv", tab)}>
        {tab === "quiz" && <QuizTab />}
        {tab === "open" && <OpenTab />}
        {tab === "behavioural" && <BehaviouralTab />}
        {tab === "coding" && <CodingTab />}
      </div>
    </main>
  );
}

// ---- quiz: pick decks, practise a set of multiple-choice cards ----------------------------------------------------------

function QuizTab() {
  const progress = useAllProgress();
  const navigate = useNavigate();
  const today = localDate(new Date());
  const stats = useMemo(() => deckStats(interviewCards, interviewDecks, progress.reviews, today), [progress.reviews, today]);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(interviewDecks));
  const toggle = (d: string) =>
    setChosen((s) => {
      const n = new Set(s);
      if (n.has(d)) n.delete(d);
      else n.add(d);
      return n;
    });
  const all = chosen.size === interviewDecks.length;
  const start = () => navigate(`/warmup?interview=${encodeURIComponent(all ? "all" : [...chosen].join(","))}`);
  return (
    <section aria-labelledby="iv-quiz-h">
      <h2 id="iv-quiz-h">Multiple-choice quiz</h2>
      <p className="muted small">
        Choose the decks, then practise a set of {INTERVIEW_SET_SIZE}: cards due for review first, then new ones. A card is mastered once you have
        answered it right often enough to be asked only every two weeks or more.
      </p>
      <table className="deck-table">
        <thead>
          <tr>
            <th scope="col">Deck</th>
            <th scope="col">Cards</th>
            <th scope="col">Seen</th>
            <th scope="col">Mastered</th>
            <th scope="col">Due</th>
          </tr>
        </thead>
        <tbody>
          {stats.map((s) => (
            <tr key={s.deck}>
              <td>
                <label className="deck-pick">
                  <input type="checkbox" checked={chosen.has(s.deck)} onChange={() => toggle(s.deck)} /> {s.deck}
                </label>
              </td>
              <td>{s.total}</td>
              <td>{s.seen}</td>
              <td>
                <span className="meter" aria-hidden="true">
                  <span style={{ width: `${s.total ? (100 * s.mastered) / s.total : 0}%` }} />
                </span>{" "}
                {s.mastered}
              </td>
              <td>{s.due > 0 ? <strong>{s.due}</strong> : 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row">
        <button className="btn primary" disabled={chosen.size === 0} onClick={start}>
          Practise {INTERVIEW_SET_SIZE} questions
        </button>
        <button className="btn" onClick={() => setChosen(all ? new Set() : new Set(interviewDecks))}>
          {all ? "Clear all" : "Choose all"}
        </button>
      </div>
    </section>
  );
}

// ---- say it out loud: an open question, the model answer, a self-grade --------------------------------------------------

function OpenTab() {
  const progress = useAllProgress();
  const today = localDate(new Date());
  const [topic, setTopic] = useState<string>("all");
  const [round, setRound] = useState(0);
  const [shown, setShown] = useState(false);
  // The order is fixed when the topic changes (or "Skip" asks for the next one), not on every answer, so the list does not
  // reshuffle under the learner's feet.
  const [queue, setQueue] = useState<OpenQuestion[]>([]);
  useEffect(() => {
    const pool = openQuestions.filter((q) => topic === "all" || q.topic === topic);
    setQueue(practiceOrder(pool, (q) => openReviewId(q.id), getState().reviews, today, String(round)));
    setShown(false);
  }, [topic, round, today]);
  const q = queue[0];
  const due = openQuestions.filter((x) => (topic === "all" || x.topic === topic) && progress.reviews[openReviewId(x.id)] && isDue(progress.reviews[openReviewId(x.id)]!, today)).length;
  const topics = interviewDecks.filter((d) => openQuestions.some((x) => x.topic === d));
  const grade = (g: Grade) => {
    if (!q) return;
    recordOpenAnswer(openReviewId(q.id), q.topic, g);
    setQueue((list) => list.slice(1));
    setShown(false);
  };
  const r = q ? progress.reviews[openReviewId(q.id)] : undefined;
  return (
    <section aria-labelledby="iv-open-h">
      <h2 id="iv-open-h">Say it out loud</h2>
      <p className="muted small">
        Interviewers want an explanation, not a letter to pick. Answer out loud (or write it down), then compare with the model answer and grade
        yourself honestly. Questions you miss come back tomorrow; &ldquo;partly&rdquo; keeps a question at its current spacing.
      </p>
      <div className="row">
        <label>
          Topic{" "}
          <select value={topic} onChange={(e) => setTopic(e.target.value)}>
            <option value="all">All topics ({openQuestions.length})</option>
            {topics.map((t) => (
              <option key={t} value={t}>
                {t} ({openQuestions.filter((x) => x.topic === t).length})
              </option>
            ))}
          </select>
        </label>
        <span className="muted small" role="status">
          {due} due for review
        </span>
      </div>
      {!q ? (
        <div className="banner ok" role="status">
          That is every question in this topic for now.{" "}
          <button className="btn" onClick={() => setRound((n) => n + 1)}>
            Go round again
          </button>
        </div>
      ) : (
        <article className="open-q">
          <div className="muted small">
            {q.topic}
            {r ? ` · asked ${r.seen} time${r.seen === 1 ? "" : "s"}` : " · new"}
          </div>
          <p className="open-prompt">{q.question}</p>
          {!shown ? (
            <div className="row">
              <button className="btn primary" onClick={() => setShown(true)}>
                Show the model answer
              </button>
              <button className="btn" onClick={() => setQueue((list) => [...list.slice(1), ...list.slice(0, 1)])}>
                Skip for now
              </button>
            </div>
          ) : (
            <>
              <h3>A good answer covers</h3>
              <ul className="points">
                {q.points.map((p, i) => (
                  <li key={i}>
                    <Markdown inline>{p}</Markdown>
                  </li>
                ))}
              </ul>
              <h3>Model answer</h3>
              <div className="model-answer">
                <Markdown>{q.answer}</Markdown>
              </div>
              {q.lesson && getLesson(q.lesson) && (
                <p className="small">
                  Learn more: <Link to={`/lesson/${q.lesson}`}>{getLesson(q.lesson)?.meta.title}</Link>
                </p>
              )}
              <fieldset className="grade">
                <legend>How did your answer compare?</legend>
                <button className="btn primary" onClick={() => grade("right")}>
                  Got it
                </button>
                <button className="btn" onClick={() => grade("partly")}>
                  Partly
                </button>
                <button className="btn" onClick={() => grade("wrong")}>
                  Missed it
                </button>
              </fieldset>
            </>
          )}
        </article>
      )}
    </section>
  );
}

// ---- behavioural: STAR stories, with notes saved to the progress ------------------------------------------------------

function BehaviouralTab() {
  const progress = useAllProgress();
  return (
    <section aria-labelledby="iv-beh-h">
      <h2 id="iv-beh-h">Behavioural questions</h2>
      <div className="star">
        <p>
          Answer these with a short story in the <strong>STAR</strong> shape, about two minutes long:
        </p>
        <dl>
          <dt>Situation</dt>
          <dd>the context, in a sentence or two</dd>
          <dt>Task</dt>
          <dd>what you were responsible for</dd>
          <dt>Action</dt>
          <dd>what <em>you</em> did (say &ldquo;I&rdquo;, not &ldquo;we&rdquo;), and why: most of the answer</dd>
          <dt>Result</dt>
          <dd>what happened, with a number if you have one, and what you learned</dd>
        </dl>
        <p className="muted small">Write your story under each prompt: notes are saved with your progress (and in exports), then practise saying it out loud.</p>
      </div>
      {behaviouralPrompts.map((b) => (
        <BehaviouralItem key={b.id} id={b.id} prompt={b.prompt} looking={b.looking} tips={b.tips} note={progress.interview.notes[b.id] ?? ""} practised={progress.interview.practised[b.id]} />
      ))}
    </section>
  );
}

function BehaviouralItem({ id, prompt, looking, tips, note, practised }: { id: string; prompt: string; looking: string; tips: string[]; note: string; practised?: string }) {
  const [text, setText] = useState(note);
  // save a moment after typing stops (and when the field is left)
  useEffect(() => {
    if (text === note) return;
    const t = setTimeout(() => setInterviewNote(id, text), 600);
    return () => clearTimeout(t);
  }, [id, text, note]);
  const today = localDate(new Date());
  return (
    <details className="behavioural" data-id={id}>
      <summary>
        <span>{prompt}</span>
        <span className="muted small">
          {note.trim() !== "" && <span className="badge">notes</span>} {practised ? (practised === today ? "practised today" : `practised ${practised}`) : ""}
        </span>
      </summary>
      <p>
        <strong>What they are listening for:</strong> {looking}
      </p>
      <ul>
        {tips.map((t, i) => (
          <li key={i}>
            <Markdown inline>{t}</Markdown>
          </li>
        ))}
      </ul>
      <label className="note-field">
        Your STAR notes
        <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => text !== note && setInterviewNote(id, text)} placeholder="Situation… Task… Action… Result…" />
      </label>
      <button className="btn" onClick={() => markPractised(id)} disabled={practised === today}>
        {practised === today ? "Practised today ✔" : "I practised this out loud"}
      </button>
    </details>
  );
}

// ---- coding: the coding-interview problems, as lessons -------------------------------------------------------------------

function CodingTab() {
  const progress = useAllProgress();
  const lessons = allLessons.filter((l) => l.meta.module === CODING_MODULE);
  return (
    <section aria-labelledby="iv-code-h">
      <h2 id="iv-code-h">Coding problems</h2>
      <p className="muted small">
        Classic whiteboard problems, solved for real: each has tests, and a Fast tier that only the intended complexity passes. In an interview, say
        your approach and its Big O before you write code, and test it on a small example out loud.
      </p>
      {lessons.length === 0 ? (
        <p className="muted">No coding problems yet.</p>
      ) : (
        <ol className="lesson-list coding-list">
          {lessons.map((l) => {
            const st = progress.lessons[l.meta.id]?.status;
            return (
              <li key={l.meta.id}>
                <Link to={`/lesson/${l.meta.id}`}>{l.meta.title}</Link>
                {st === "complete" ? (
                  <span className="badge ok"> solved</span>
                ) : st === "in_progress" ? (
                  <span className="badge"> started</span>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
