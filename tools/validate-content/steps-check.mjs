// Checks the `steps:` of every lesson that has them (content/AUTHORING.md), without running anything:
//   - the steps are well formed (kebab-case ids, a title, a test prefix; no prefix is the start of another);
//   - lesson.md has one `<!-- step: id -->` line per step, in the same order, with text under each;
//   - every step has tests in the hidden test file (by the step's prefix), and at least one in the "works" tier.
// A mistake here would not break the lesson: the page would just show an empty step or results that lead with nothing, which
// is why it is checked.
//
//   node steps-check.mjs [lesson-substring]
//
// Shares app/src/content/steps.ts with the lesson page, so the rules cannot drift. Needs Node 22.18 or newer (type stripping).
import { readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "yaml";
import { CONTENT_ROOT, findLessonDirs, readTree } from "./lessons.mjs";

const filter = process.argv.slice(2).find((a) => !a.startsWith("--"));
let steps;
try {
  steps = await import(pathToFileURL(join(CONTENT_ROOT, "..", "app", "src", "content", "steps.ts")).href);
} catch (e) {
  console.error(`cannot load app/src/content/steps.ts (${e.message}). It is TypeScript that Node runs directly: use Node 22.18 or newer.`);
  process.exit(2);
}
const { STEP_MARKER, splitSteps, stepOf } = steps;
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const TEST_DECL = /ZTH_TEST(?:_TIMEOUT)?\(\s*"([a-z]+)"\s*,\s*"((?:[^"\\]|\\.)*)"/g;

/** `{ tier, name }` of every test declared in the hidden test files (names unescaped like the C++ compiler does). */
function declaredTests(tests) {
  const out = [];
  for (const src of Object.values(tests)) {
    for (const m of src.matchAll(TEST_DECL)) out.push({ tier: m[1], name: m[2].replace(/\\(["\\])/g, "$1").replace(/\\n/g, "\n").replace(/\\t/g, "\t") });
  }
  return out;
}

/** The step lines of lesson.md outside code fences, in order. */
function markerIds(md) {
  const ids = [];
  let fence = false;
  for (const line of md.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const id = fence ? undefined : STEP_MARKER.exec(line)?.[1];
    if (id) ids.push(id);
  }
  return ids;
}

export function stepProblems(lesson, md, tests, starterNames) {
  const errors = [];
  const list = lesson.steps;
  if (!Array.isArray(list) || list.length < 2) return ["steps: needs at least two steps (a lesson with one task needs no steps)"];
  const ids = new Set();
  for (const [i, s] of list.entries()) {
    const at = `steps[${i}]`;
    if (typeof s?.id !== "string" || !KEBAB.test(s.id)) errors.push(`${at}: "id" must be kebab-case`);
    else if (ids.has(s.id)) errors.push(`${at}: duplicate id "${s.id}"`);
    else ids.add(s.id);
    if (typeof s?.title !== "string" || !s.title.trim()) errors.push(`${at}: "title" must be a non-empty string`);
    if (typeof s?.tests !== "string" || !s.tests.trim()) errors.push(`${at}: "tests" must be a non-empty prefix of the test names`);
  }
  if (errors.length) return errors;
  for (const a of list) for (const b of list) if (a !== b && b.tests.startsWith(a.tests)) errors.push(`steps "${a.id}" and "${b.id}": the prefix "${a.tests}" is the start of "${b.tests}", so a test could belong to either`);

  const marks = markerIds(md);
  const want = list.map((s) => s.id);
  for (const id of marks) if (!ids.has(id)) errors.push(`lesson.md: "<!-- step: ${id} -->" names a step that lesson.yaml does not declare`);
  for (const id of want) {
    const n = marks.filter((m) => m === id).length;
    if (n !== 1) errors.push(`lesson.md: step "${id}" must have exactly one "<!-- step: ${id} -->" line (found ${n})`);
  }
  if (!errors.length && marks.join() !== want.join()) errors.push(`lesson.md: the step lines are in the order ${marks.join(", ")}; lesson.yaml has ${want.join(", ")}`);
  if (!errors.length) {
    const text = splitSteps(md, list);
    for (const s of list) if (!text.byId[s.id]) errors.push(`lesson.md: step "${s.id}" has no text under its line`);
  }

  const declared = declaredTests(tests);
  if (declared.length === 0) errors.push("tests: found no ZTH_TEST declarations to match the steps against");
  else {
    for (const s of list) {
      const mine = declared.filter((t) => stepOf(t.name, list)?.id === s.id);
      if (mine.length === 0) errors.push(`step "${s.id}": no test name starts with "${s.tests}"`);
      else if (lesson.tiers?.works && !mine.some((t) => t.tier === "works")) errors.push(`step "${s.id}": none of its tests is in the "works" tier, so the step could be finished without passing a basic test`);
    }
  }
  if (starterNames && list.some((s) => s.files !== undefined)) errors.push(...fileProblems(lesson, list, starterNames));
  return errors;
}

/** `steps[].files`: real files, an editable one in every step, and no editable file that no step shows. */
function fileProblems(lesson, list, starterNames) {
  const errors = [];
  const editable = lesson.files?.editable ?? [];
  const shown = new Set();
  for (const s of list) {
    if (!Array.isArray(s.files) || s.files.length === 0) {
      errors.push(`step "${s.id}": once one step has "files", every step needs a non-empty list`);
      continue;
    }
    for (const f of s.files) {
      if (!starterNames.includes(f)) errors.push(`step "${s.id}": "${f}" is not a file in starter/`);
      shown.add(f);
    }
    if (!s.files.some((f) => editable.includes(f))) errors.push(`step "${s.id}": none of its files is editable, so there is nothing to write`);
  }
  for (const f of editable) if (!shown.has(f)) errors.push(`files.editable: "${f}" is in no step's "files", so the student could not open it`);
  return errors;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  let checked = 0;
  let bad = 0;
  for (const dir of await findLessonDirs()) {
    const rel = relative(CONTENT_ROOT, dir).split(sep).join("/");
    if (filter && !rel.includes(filter)) continue;
    const lesson = parse(await readFile(join(dir, "lesson.yaml"), "utf8"));
    if (!lesson.steps) continue;
    checked++;
    const md = await readFile(join(dir, "lesson.md"), "utf8");
    const errors = stepProblems(lesson, md, await readTree(join(dir, "tests")), Object.keys(await readTree(join(dir, "starter"))));
    if (errors.length) {
      bad++;
      console.log(`FAIL  ${lesson.id}`);
      for (const e of errors) console.log(`      - ${e}`);
    } else console.log(`ok    ${lesson.id}  (${lesson.steps.length} steps)`);
  }
  console.log(`\n${checked} lesson(s) with steps checked, ${bad} with problems`);
  if (bad) process.exit(1);
}
