// End-to-end checks for the debugger on a lesson page: Debug records what Run runs (the read-only main.cpp and the learner's
// header), the editor follows the steps from file to file, breakpoints belong to a file, and "Debug this test" records one
// failing test of Run Tests (only the learner's code; the hidden test's verdict at the end). Needs the Docker runner, with
// the debugger in its sandbox image.
//   usage: node lesson-debugger.mjs   env: APP_URL (default http://localhost:5173), RUNNER_URL, SHOTS (screenshot dir)
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { createSuite } from "./lib.mjs";

const t = createSuite({});
const { APP, check, shot } = t;
const LESSON = "core.generics.test-out";
const SOLUTION = new URL("../../content/tracks/core/05-generic-programming/00-test-out-max-by/solution/max_by.hpp", import.meta.url);
// The solution with the comparison turned round: it finds the smallest key, so most tests fail. Line 26 is `best = it;`.
const BUGGY = (await readFile(SOLUTION, "utf8")).replace("if (comp(best_key, key)) {", "if (comp(key, best_key)) {");

await t.launch();
try {
  const page = await t.newPage();
  await page.goto(`${APP}/#/lesson/${LESSON}`);
  await page.locator(".monaco-editor").first().waitFor({ timeout: 30000 });
  const right = page.locator("section.right");
  const status = right.locator(".dbg [role=status]");
  const at = async () => ((await status.textContent()) ?? "").trim();
  const press = (action) => right.locator(`.dbg-btn[data-action="${action}"]`).click();
  const activeTab = async () => ((await page.locator('[role=tab][aria-selected=true][id^="files-"]').textContent()) ?? "").trim();
  const waitDebugger = async () => {
    await right.locator(".dbg, .results .banner.error").first().waitFor({ timeout: 90000 });
    if ((await right.locator(".dbg").count()) === 0) throw new Error(`no debugger: ${(await right.locator(".results").textContent())?.slice(0, 300)}`);
  };
  /** Monaco paints decorations on its next frame: wait (briefly) for the count to settle at what is expected. */
  const settle = async (selector, want) => {
    const loc = page.locator(selector);
    for (let i = 0; i < 30 && (await loc.count()) !== want; i++) await page.waitForTimeout(100);
    return loc.count();
  };
  const editorText = async () => ((await page.locator(".monaco-editor .view-lines").first().textContent()) ?? "").replace(/\s+/g, " ");

  const debugButton = right.getByRole("button", { name: "⏯ Debug" });
  check((await debugButton.count()) === 1, "the lesson toolbar has a Debug button next to Run and Run Tests (Docker runner)");
  await t.setFile(page, "max_by.hpp", BUGGY);

  // ---- Debug records what Run runs: it starts in the read-only main.cpp and steps into the learner's header
  await debugButton.click();
  await waitDebugger();
  check(/^Step 1 of \d+: main\.cpp line \d+ in main\.$/.test(await at()), `the debugger opens at the first line of main, naming the file (${await at()})`);
  check((await activeTab()).startsWith("main.cpp"), `the editor shows main.cpp, where the program is (${await activeTab()})`);
  check((await page.locator(".results [role=tablist]").count()) === 0, "the debugger takes the place of the results");
  check((await right.getByRole("button", { name: "▶ Run" }).count()) === 0 && (await right.getByRole("button", { name: "■ Stop debugging" }).count()) === 1, "while debugging, Run and Run Tests give way to Stop debugging");
  check(await right.getByRole("button", { name: "Reset" }).isDisabled(), "Reset is off while debugging");
  await shot(page, "lesson-debugger-start");

  for (let i = 0; i < 5 && !/max_by\.hpp/.test(await at()); i++) await press("into");
  check(/max_by\.hpp line \d+ in max_by</.test(await at()), `Step into goes into the header's template (${await at()})`);
  check((await activeTab()).startsWith("max_by.hpp"), "the editor switches to the header's tab by itself");
  check((await settle(".monaco-editor .dbg-line", 1)) === 1, "the current line is highlighted in the header");
  const frames = right.locator(".dbg-frame");
  check((await frames.count()) === 2 && /main\.cpp:\d+/.test((await frames.nth(1).textContent()) ?? ""), "the call stack names each frame's file and line");

  // typing while stepping changes nothing
  const before = await editorText();
  await page.locator(".monaco-editor .view-lines").first().click();
  await page.keyboard.type("oops");
  await page.waitForTimeout(200);
  check(before.length > 100 && (await editorText()) === before, "the code is read-only while debugging");

  await frames.nth(1).click();
  check((await activeTab()).startsWith("main.cpp"), "choosing the caller in the call stack shows its file");
  check((await settle(".monaco-editor .dbg-line.caller", 1)) === 1, "the caller's line is marked");
  await shot(page, "lesson-debugger-caller");

  // ---- a watch on a lesson page: recorded again, at the same step
  const stepBefore = await at();
  const wbox = right.getByLabel("Add a watch expression");
  await wbox.fill("6 * 7");
  await wbox.press("Enter");
  await right.locator(".dbg-watch .dbg-tree > li").first().waitFor({ timeout: 90000 });
  await waitDebugger();
  check(/= 42/.test((await right.locator(".dbg-watch .dbg-tree > li").first().textContent()) ?? ""), "a watch is evaluated on a lesson page too");
  check((await at()) === stepBefore, `...and the debugger is back at the same step (${await at()})`);
  await right.getByRole("button", { name: "Stop watching 6 * 7" }).click();
  for (let i = 0; i < 900 && (await right.locator(".dbg-watch .dbg-tree > li").count()) !== 0; i++) await page.waitForTimeout(100);
  await waitDebugger();

  // ---- the memory view on a lesson page: recorded again with addresses, at the same step
  const stepForMemory = await at();
  await right.getByLabel(/Memory view/).check();
  await page.waitForTimeout(400);
  await waitDebugger();
  await right.locator(".mem-row").first().waitFor({ timeout: 30000 });
  check((await right.locator(".mem-row").count()) > 0 && (await at()) === stepForMemory, `the memory view shows the variables of the calls, at the same step (${await right.locator(".mem-row").count()} rows)`);
  await right.getByLabel(/Memory view/).uncheck();
  check((await right.locator(".mem").count()) === 0, "and switches off again");

  // ---- the print box on a lesson page: one answer at this step, no watch added
  const pbox = right.getByLabel("Print an expression");
  await pbox.fill("6 * 7");
  await pbox.press("Enter");
  await right.locator(".dbg-print .dbg-tree > li").first().waitFor({ timeout: 90000 });
  await waitDebugger();
  check(/= 42/.test((await right.locator(".dbg-print .dbg-tree > li").first().textContent()) ?? "") && (await right.locator(".dbg-watch .dbg-tree > li").count()) === 0, "printing an expression on a lesson page answers without adding a watch");

  // ---- breakpoints belong to a file, stay when switching tabs, and Debug opens at the first one
  await right.getByRole("button", { name: "■ Stop debugging" }).click();
  check((await page.locator(".results [role=tablist]").count()) === 1, "Stop debugging brings the results back");
  await page.getByRole("tab", { name: /^max_by\.hpp/ }).click();
  await page.locator(".monaco-editor .line-numbers", { hasText: /^26$/ }).click();
  check((await settle(".monaco-editor .dbg-bp", 1)) === 1, "clicking a line number of the header sets a breakpoint");
  await page.getByRole("tab", { name: /^main\.cpp/ }).click();
  check((await settle(".monaco-editor .dbg-bp", 0)) === 0, "main.cpp shows no breakpoint (it is the header's)");
  await page.getByRole("tab", { name: /^max_by\.hpp/ }).click();
  check((await settle(".monaco-editor .dbg-bp", 1)) === 1, "the breakpoint is still there after switching tabs");
  await debugButton.click();
  await waitDebugger();
  check(/max_by\.hpp line 26 in /.test(await at()), `Debug opens at the breakpoint in the header (${await at()})`);
  check(/Breakpoints: max_by\.hpp:26/.test((await right.locator(".dbg-bps").textContent()) ?? ""), "the breakpoints are listed with their file");
  // a condition on a header's line: recorded again, and Continue still stops there (the condition always holds)
  await right.getByRole("button", { name: "Edit the breakpoint at max_by.hpp:26" }).click();
  await right.getByLabel("Stop only when").fill("1 == 1");
  await right.getByRole("button", { name: "Save" }).click();
  await page.waitForTimeout(400);
  await waitDebugger();
  check(/\(when 1 == 1\)/.test((await right.locator(".dbg-bps").textContent()) ?? ""), "a condition on a line of a header is kept, and the run recorded again");
  await press("continue");
  check(/max_by\.hpp line 26 in /.test(await at()), `Continue stops at the conditional breakpoint in the header (${await at()})`);
  const first = await at();
  await page.keyboard.press("F8");
  check(/max_by\.hpp line 26 in /.test(await at()) && (await at()) !== first, `F8 continues to the next time it gets there (${await at()})`);
  await right.locator(".dbg-bps").getByRole("button", { name: "Clear all" }).click();
  check((await settle(".monaco-editor .dbg-bp", 0)) === 0, "Clear all removes the breakpoints");
  await right.getByRole("button", { name: "■ Stop debugging" }).click();

  // ---- Debug this test: from a failing test of Run Tests
  await t.runTests(page, /tests passed/);
  const debugLinks = page.locator(".results .t-debug");
  const failed = await page.locator(".results .tests li:not(.t-pass)").count();
  check((await debugLinks.count()) === failed && failed > 0, `each test that did not pass has "Debug this test" (${await debugLinks.count()} of ${failed})`);
  check((await page.locator(".results .tests li.t-pass .t-debug").count()) === 0, "passing tests have none");
  const row = debugLinks.first().locator("xpath=ancestor::li[1]");
  const name = ((await row.locator(".tname").textContent()) ?? "").trim();
  await debugLinks.first().click();
  await waitDebugger();
  check(((await right.locator(".dbg-test").textContent()) ?? "").includes(name), `the debugger says which test it is recording (${name})`);
  check(/max_by\.hpp line \d+/.test(await at()), `it starts in the learner's code, not in the hidden test (${await at()})`);
  check(/called from the test/.test((await right.locator(".dbg-stack").textContent()) ?? ""), "the call stack says the test called it (its code is hidden)");
  check(!(((await right.locator('.dbg-console[data-stream="stdout"]').textContent()) ?? "").includes("@@ZTH")), "the harness's protocol lines are not shown as output");
  await press("end");
  const end = ((await right.locator(".dbg-end").textContent()) ?? "").trim();
  check(/^The test failed: .+/.test(end), `the last step gives the test's verdict (${end})`);
  await shot(page, "lesson-debugger-test");
  const axe = await new AxeBuilder({ page }).include(".dbg-results").analyze();
  check(axe.violations.length === 0, `no accessibility violations in the debugger (${axe.violations.map((v) => v.id).join(", ")})`);
  for (const v of axe.violations) for (const n of v.nodes.slice(0, 4)) console.log("   ", v.id, n.target.join(" "), (n.failureSummary ?? "").split("\n").slice(1, 2).join(""));
  await right.getByRole("button", { name: "■ Stop debugging" }).click();
  check((await page.locator(".results .tests li").count()) > 0, "after debugging a test, the test results are still there");
} catch (e) {
  t.crashed(e);
}
await t.finish();
