// UI checks for Module 2 (Data and Memory): every lesson is solved through the real UI with its reference
// solution (including the multi-file ones), the Fast tier is driven by allocation counting, the module completes
// and awards its badges, and the test-out still completes the module on its own.
//   usage: node module2.mjs        env: APP_URL (default http://localhost:5173), SHOTS (screenshot dir)
import { createSuite } from "./lib.mjs";

const t = createSuite({ track: "02-data-and-memory/" });
const { APP, check, shot, open, setCode, setFile, runTests, solutionFiles, solve, newPage } = t;

await t.launch();

try {
  const page = await newPage();

  await solve(page, "core.data-and-memory.arrays", "01-arrays-and-std-array", "arrays");

  // ---------------- vector: the Fast tier counts heap allocations ----------------
  await open(page, "core.data-and-memory.vector");
  const wasteful = (await solutionFiles("02-vector"))["decode.cpp"].replace("out.reserve(total);  // one allocation instead of repeated growth", "(void)total;");
  await page.locator(".stepnav").getByRole("button", { name: /Whole lesson/ }).click();
  for (const [n, x] of Object.entries(await solutionFiles("02-vector"))) await setFile(page, n, x);
  await setFile(page, "decode.cpp", wasteful);
  let b = await runTests(page, /failed|tests passed/);
  check(!/All tests passed/.test(b), `vector: a solution without reserve does not pass everything (${b})`);
  check(/heap allocation/.test((await page.locator(".results .panel-body").first().textContent()) ?? ""), "vector: the failure message talks about heap allocations");
  check(/fast/i.test((await page.locator(".results").textContent()) ?? ""), "vector: the Fast tier is shown");
  await shot(page, "m2-vector-fast-fail");
  await setFile(page, "decode.cpp", (await solutionFiles("02-vector"))["decode.cpp"]);
  b = await runTests(page, /All tests passed/);
  check(/All tests passed/.test(b), `vector: the reference solution passes all tiers: ${b}`);

  // ---------------- Big O: the Fast tier counts element reads ----------------
  await open(page, "core.data-and-memory.big-o");
  check(((await page.locator(".md h1").textContent()) ?? "").includes("Big O"), "big-o: the lesson opens after the vector lesson's position (3)");
  const linear = (await solutionFiles("03-big-o"))["main.cpp"].replace(
    "    std::size_t lo = 0;\n    std::size_t hi = sorted.size();",
    "    for (std::size_t k = 0; k < sorted.size(); ++k) if (sorted[k] >= x) return k;\n    return sorted.size();\n    std::size_t lo = 0;\n    std::size_t hi = sorted.size();",
  );
  await setCode(page, linear);
  b = await runTests(page, /failed|tests passed/);
  check(!/All tests passed/.test(b) && /log2/.test((await page.locator(".results").textContent()) ?? ""), `big-o: a linear search fails the Fast tier's read count (${b})`);
  await setCode(page, (await solutionFiles("03-big-o"))["main.cpp"]);
  b = await runTests(page, /All tests passed/);
  check(/All tests passed/.test(b), `big-o: the reference solution passes all tiers: ${b}`);

  await solve(page, "core.data-and-memory.strings", "04-strings-and-string-view", "strings");
  await solve(page, "core.data-and-memory.references", "05-references", "references");

  // ---------------- pointers: leak / double-free detection through the UI ----------------
  await open(page, "core.data-and-memory.pointers");
  const leaky = (await solutionFiles("06-pointers-and-the-heap"))["remove_first.cpp"].replace("    delete cur;                                                 // ...then delete\n", "");
  await page.locator(".stepnav").getByRole("button", { name: /Whole lesson/ }).click();
  for (const [n, x] of Object.entries(await solutionFiles("06-pointers-and-the-heap"))) await setFile(page, n, x);
  await setFile(page, "remove_first.cpp", leaky);
  b = await runTests(page, /failed|tests passed/);
  check(!/All tests passed/.test(b), `pointers: a remove_first that forgets to delete does not pass (${b})`);
  check(/memory leak/.test((await page.locator(".results .panel-body").first().textContent()) ?? ""), "pointers: the Clean tier reports the leak");
  await shot(page, "m2-pointers-leak");
  await solve(page, "core.data-and-memory.pointers", "06-pointers-and-the-heap", "pointers");

  await solve(page, "core.data-and-memory.structs", "07-structs-and-classes", "structs (geometry.hpp)");

  // ---------------- find the bug: two files ----------------
  await open(page, "core.data-and-memory.find-the-bug");
  b = await runTests(page, /failed|did not compile|tests passed/);
  const bugText = (await page.locator(".results .panel-body").first().textContent()) ?? "";
  check(/-572662307/.test(bugText), "find-the-bug: the use-after-free shows the 0xDDDDDDDD pattern");
  await shot(page, "m2-find-the-bug");
  const bugSol = await solutionFiles("08-find-the-bug");
  await setFile(page, "bugs.hpp", bugSol["bugs.hpp"]);
  await setFile(page, "main.cpp", bugSol["main.cpp"]);
  b = await runTests(page, /All tests passed/);
  check(/All tests passed/.test(b), `find-the-bug: ${b}`);

  // ---------------- capstone ----------------
  await open(page, "core.data-and-memory.capstone-inventory");
  await setCode(page, (await solutionFiles("09-capstone-inventory-tracker"))["main.cpp"]);
  await page.locator("details.stdin summary").click();
  await page.locator("details.stdin textarea").fill("add widget 5 2.50\nadd bolt 10 0.25\nreport\nremove widget 9\nquit\n");
  await page.getByRole("button", { name: /^▶ Run$/ }).click();
  await page.getByRole("tab", { name: "Console" }).click();
  await page.locator(".console", { hasText: "total:" }).first().waitFor({ timeout: 30000 });
  const out = await page.locator(".console").first().textContent();
  check(out === "added 5 widget (now 5)\nadded 10 bolt (now 10)\nbolt x10 @ 0.25 = 2.50\nwidget x5 @ 2.50 = 12.50\ntotal: 15.00\nerror: not enough widget (have 5)\n", "capstone: Run feeds stdin and prints the report");
  b = await runTests(page, /All tests passed/);
  check(/All tests passed/.test(b), `capstone: ${b}`);
  await shot(page, "m2-capstone-pass");

  // ---------------- the module is complete by lessons alone ----------------
  await page.goto(`${APP}/#/`);
  const module2 = page.locator("section.module", { hasText: "Data and Memory" });
  await module2.waitFor();
  const head = (await module2.locator("h2").textContent()) ?? "";
  check(/module complete/.test(head) && !/tested out/.test(head), `Module 2 is complete by finishing the lessons (${head.trim()})`);
  check((await module2.locator(".lesson-list a").count()) === 10, "Module 2 lists test-out + 8 lessons + capstone");
  check(!/More lessons are on the way/.test((await module2.textContent()) ?? ""), "the 'more lessons are on the way' note is gone");
  await shot(page, "m2-home");

  await page.goto(`${APP}/#/profile`);
  await page.locator(".badge-card.earned").first().waitFor();
  const earned = (await page.locator(".badge-card.earned .bname").allTextContents()).map((t) => t.trim());
  for (const name of ["Module Master II", "Pointer Whisperer", "Bug Hunter", "Need for Speed", "Squeaky Clean", "Flawless"]) {
    check(earned.some((n) => n.includes(name)), `badge earned: ${name}`);
  }
  await shot(page, "m2-profile");
  await page.close();

  // ---------------- the test-out completes the module by itself (fresh storage) ----------------
  const fresh = await newPage();
  await open(fresh, "core.data-and-memory.test-out");
  b = await runTests(fresh, /did not compile|tests passed|failed/);
  check(!/All tests passed/.test(b), `test-out: the initial code does not pass (${b})`);
  await setCode(fresh, (await solutionFiles("00-test-out-rotate-and-dedupe"))["main.cpp"]);
  b = await runTests(fresh, /All tests passed/);
  check(/All tests passed/.test(b), `test-out: ${b}`);
  await fresh.goto(`${APP}/#/`);
  check(((await fresh.locator("section.module", { hasText: "Data and Memory" }).locator("h2 .badge.ok").textContent()) ?? "").includes("tested out"), "passing the test-out completes the module (tested out)");
  await shot(fresh, "m2-testout-home");
  await fresh.close();
} catch (e) {
  t.crashed(e);
}

await t.finish();
