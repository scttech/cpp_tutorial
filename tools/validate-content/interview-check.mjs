// Checks the interview prep content besides the multiple-choice decks (those are warm-up banks: warmups-check.mjs):
//   content/interview/open.yaml         "say it out loud" questions: id, topic (one of the interview decks), question,
//                                       2 to 8 key points, a model answer, and an optional lesson link
//   content/interview/behavioural.yaml  behavioural prompts: id, prompt, what the interviewer is listening for, 1 to 6 tips
// Ids are unique within each file; questions are not duplicated; every interview deck has some open questions.
// usage: node interview-check.mjs
import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const ROOT = resolve(fileURLToPath(new URL("../../content", import.meta.url)));
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const problems = [];

async function collectLessonIds(dir, out = new Set()) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) await collectLessonIds(p, out);
    else if (e.name === "lesson.yaml") {
      const id = /^id:\s*(\S+)/m.exec(await readFile(p, "utf8"))?.[1];
      if (id) out.add(id);
    }
  }
  return out;
}
const lessonIds = await collectLessonIds(join(ROOT, "tracks"));

// the interview decks are the topics of the interview-*.yaml banks
const decks = new Set();
for (const f of (await readdir(join(ROOT, "warmups"))).filter((n) => /^interview-.*\.yaml$/.test(n))) {
  for (const q of parse(await readFile(join(ROOT, "warmups", f), "utf8")) ?? []) if (q && typeof q.topic === "string") decks.add(q.topic);
}

async function load(name) {
  try {
    const doc = parse(await readFile(join(ROOT, "interview", name), "utf8"));
    if (!Array.isArray(doc)) problems.push(`${name}: must be a list`);
    return Array.isArray(doc) ? doc : [];
  } catch (e) {
    problems.push(`${name}: ${String(e.message).split("\n")[0]}`);
    return [];
  }
}
const strList = (v, min, max, len = 300) => Array.isArray(v) && v.length >= min && v.length <= max && v.every((x) => typeof x === "string" && x.trim() !== "" && x.length <= len);

// ---- open questions ----
const open = await load("open.yaml");
const seen = new Set();
const asked = new Set();
const perDeck = new Map([...decks].map((d) => [d, 0]));
open.forEach((q, i) => {
  const at = (m) => problems.push(`open.yaml #${i + 1}${q?.id ? ` (${q.id})` : ""}: ${m}`);
  if (typeof q !== "object" || q === null || Array.isArray(q)) return at("not a mapping");
  const extra = Object.keys(q).filter((k) => !["id", "topic", "question", "points", "answer", "lesson"].includes(k));
  if (extra.length) at(`unknown field ${extra.join(", ")}`);
  if (typeof q.id !== "string" || !KEBAB.test(q.id)) at("id must be kebab-case");
  else if (seen.has(q.id)) at("id used twice");
  else seen.add(q.id);
  if (!decks.has(q.topic)) at(`topic must be one of the interview decks: ${[...decks].join(", ")}`);
  else perDeck.set(q.topic, perDeck.get(q.topic) + 1);
  if (typeof q.question !== "string" || q.question.trim().length < 12) at("question must be a string of at least 12 characters");
  else if (asked.has(q.question.trim().toLowerCase())) at("the same question is asked twice");
  else asked.add(q.question.trim().toLowerCase());
  if (!strList(q.points, 2, 8)) at("points must be 2 to 8 non-empty strings (300 characters at most)");
  if (typeof q.answer !== "string" || q.answer.trim().length < 80) at("answer must be a string of at least 80 characters");
  else if (q.answer.length > 3000) at("answer is too long (3000 characters at most)");
  if (q.lesson !== undefined && !lessonIds.has(q.lesson)) at(`lesson ${q.lesson} does not exist`);
});
for (const [d, n] of perDeck) if (n === 0) problems.push(`open.yaml: the ${d} deck has no open questions`);

// ---- behavioural prompts ----
const beh = await load("behavioural.yaml");
const bseen = new Set();
beh.forEach((q, i) => {
  const at = (m) => problems.push(`behavioural.yaml #${i + 1}${q?.id ? ` (${q.id})` : ""}: ${m}`);
  if (typeof q !== "object" || q === null || Array.isArray(q)) return at("not a mapping");
  const extra = Object.keys(q).filter((k) => !["id", "prompt", "looking", "tips"].includes(k));
  if (extra.length) at(`unknown field ${extra.join(", ")}`);
  if (typeof q.id !== "string" || !KEBAB.test(q.id)) at("id must be kebab-case");
  else if (bseen.has(q.id)) at("id used twice");
  else bseen.add(q.id);
  if (typeof q.prompt !== "string" || q.prompt.trim().length < 12) at("prompt must be a string of at least 12 characters");
  if (typeof q.looking !== "string" || q.looking.trim().length < 20) at("looking must be a string of at least 20 characters");
  if (!strList(q.tips, 1, 6)) at("tips must be 1 to 6 non-empty strings (300 characters at most)");
});

for (const p of problems) console.log(`FAIL  ${p}`);
console.log(`${open.length} open question(s) over ${decks.size} deck(s) (${[...perDeck].map(([d, n]) => `${d} ${n}`).join(", ")}), ${beh.length} behavioural prompt(s)${problems.length ? `, ${problems.length} problem(s)` : ""}`);
process.exit(problems.length ? 1 : 0);
