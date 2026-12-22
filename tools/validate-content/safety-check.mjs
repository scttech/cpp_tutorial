// Runs every lesson's reference solution through the static analysis (code-safety: the instant patterns plus clang-tidy and
// cppcheck in the sandbox) with ALL standards enabled, and compares the result with content/safety-baseline.json.
//
// The course teaches safe habits, so its own model answers should not introduce hazards unnoticed. Some findings are
// accepted (a lesson about raw pointers uses raw pointers); those are recorded in the baseline, per lesson and per
// hazard topic. This check is a RATCHET: a finding that is not in the baseline fails the run, so a new hazard in a
// solution has to be looked at and either fixed or accepted on purpose.
//
//   node safety-check.mjs [lesson-substring]             compare with the baseline (exit 1 on a new finding)
//   node safety-check.mjs --update [lesson-substring]    write the baseline from the current findings
//   node safety-check.mjs --strict                       also fail when the baseline allows more than the code has now
//
// Needs the runner (RUNNER_URL, default http://localhost:8080) with the sandbox image that has the `analyze` mode.
// Loads code-safety's TypeScript directly, which needs Node 22.18 or newer (type stripping).
import { readFile, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { CONTENT_ROOT, findLessonDirs, loadLesson } from "./lessons.mjs";
import { runJob } from "./runner-client.mjs";

const args = process.argv.slice(2);
const update = args.includes("--update");
const strict = args.includes("--strict");
const filter = args.find((a) => !a.startsWith("--"));
const BASELINE = join(CONTENT_ROOT, "safety-baseline.json");
const CONCURRENCY = 3;

let safety;
try {
  safety = await import(pathToFileURL(join(CONTENT_ROOT, "..", "code-safety", "src", "index.ts")).href);
} catch (e) {
  console.error(`cannot load code-safety (${e.message}). It is TypeScript that Node runs directly: use Node 22.18 or newer.`);
  process.exit(2);
}
const { STANDARD_IDS, combine, engineFindings, engineRequest, patternFindings } = safety;

/** { topic: count } and the findings behind it, for the editable solution files of one lesson. */
async function analyse(dir) {
  const lesson = await loadLesson(dir);
  const solutionFiles = Object.keys(lesson.solution ?? {}).filter((f) => /\.(cpp|cc|cxx|hpp|h)$/.test(f));
  if (solutionFiles.length === 0) return { id: lesson.lesson.id, skipped: "no solution" };
  if ((lesson.lesson.requires ?? []).includes("testing-tools")) return { id: lesson.lesson.id, skipped: "needs a test library the analysis sandbox does not link" };
  const files = { ...lesson.starterReadonly, ...Object.fromEntries(solutionFiles.map((f) => [f, lesson.solution[f]])) };
  const flags = (lesson.lesson.flags ?? ["-std=c++20"]).filter((f) => !f.startsWith("-fsanitize"));
  const res = await runJob({ mode: "analyze", userFiles: files, testFiles: {}, flags, analysis: engineRequest(STANDARD_IDS), limits: { wallMs: 20000, memoryMb: 512 } });
  if (!res.analysis) throw new Error(`the runner returned no analysis (${res.compileOutput?.slice(0, 200) ?? "no output"}). Is the sandbox image up to date?`);
  const outcome = engineFindings(res.analysis.findings, files, STANDARD_IDS);
  const mine = (f) => solutionFiles.includes(f.file);
  const findings = combine(patternFindings(files, STANDARD_IDS).filter(mine), outcome.findings.filter(mine));
  const counts = {};
  for (const f of findings) counts[f.topic] = (counts[f.topic] ?? 0) + 1;
  return { id: lesson.lesson.id, counts, findings, incomplete: outcome.incomplete };
}

async function pool(items, worker) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    for (let i = next++; i < items.length; i = next++) out[i] = await worker(items[i]);
  }));
  return out;
}

const rel = (d) => relative(CONTENT_ROOT, d).split(sep).join("/");
const dirs = (await findLessonDirs()).filter((d) => !filter || rel(d).includes(filter));
const results = await pool(dirs, async (dir) => {
  try { return await analyse(dir); } catch (e) { return { id: rel(dir), error: e.message }; }
});

let baseline = { lessons: {} };
try { baseline = JSON.parse(await readFile(BASELINE, "utf8")); } catch { /* none yet */ }

if (update) {
  const lessons = filter ? { ...baseline.lessons } : {};
  for (const r of results) {
    if (r.error) { console.error(`ERROR ${r.id}: ${r.error}`); process.exitCode = 1; continue; }
    if (r.skipped) { delete lessons[r.id]; continue; }
    if (Object.keys(r.counts).length) lessons[r.id] = Object.fromEntries(Object.entries(r.counts).sort(([a], [b]) => a.localeCompare(b)));
    else delete lessons[r.id];
  }
  const sorted = Object.fromEntries(Object.entries(lessons).sort(([a], [b]) => a.localeCompare(b)));
  const note = "Findings the course's own reference solutions are known to have, per lesson and hazard topic (all standards enabled). Written by `npm run safety:update` in tools/validate-content; CI fails on anything not listed here.";
  if (process.exitCode !== 1) {
    await writeFile(BASELINE, JSON.stringify({ note, lessons: sorted }, null, 2) + "\n");
    console.log(`wrote ${relative(process.cwd(), BASELINE)}: ${Object.keys(sorted).length} lesson(s) with accepted findings`);
  }
  process.exit();
}

let bad = 0, stale = 0, incomplete = 0, skipped = 0, clean = 0;
for (const r of results) {
  if (r.error) { console.log(`FAIL  ${r.id}\n      - ${r.error}`); bad++; continue; }
  if (r.skipped) { skipped++; continue; }
  if (r.incomplete) incomplete++;
  const allowed = baseline.lessons[r.id] ?? {};
  const newOnes = Object.entries(r.counts).filter(([t, n]) => n > (allowed[t] ?? 0));
  const slack = Object.entries(allowed).filter(([t, n]) => (r.counts[t] ?? 0) < n);
  if (newOnes.length) {
    bad++;
    console.log(`FAIL  ${r.id}`);
    for (const [topic, n] of newOnes) {
      console.log(`      - ${topic}: ${n} found, ${allowed[topic] ?? 0} accepted`);
      for (const f of r.findings.filter((x) => x.topic === topic).slice(0, 5)) console.log(`          ${f.file}:${f.line}  ${f.title}`);
    }
  } else if (strict && slack.length) {
    stale++;
    console.log(`STALE ${r.id}: the baseline accepts more than the code has (${slack.map(([t]) => t).join(", ")}); run \`npm run safety:update\``);
  } else if (Object.keys(r.counts).length === 0) clean++;
}
console.log(`\n${results.length - skipped} lesson(s) analysed, ${clean} clean, ${bad} with new findings` +
  `${incomplete ? `, ${incomplete} did not compile cleanly (partial analysis)` : ""}${skipped ? `, ${skipped} skipped` : ""}${stale ? `, ${stale} stale` : ""}`);
if (bad || stale) {
  console.log("If a finding is acceptable for that lesson, record it with: npm run safety:update (then review the diff of content/safety-baseline.json).");
  process.exit(1);
}
