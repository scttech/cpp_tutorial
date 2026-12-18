// End-to-end checks for the Playground debugger: Debug records a run, then the learner steps through it forwards and
// backwards (over, into, out, to a breakpoint) with the call stack, the variables (expandable, marked when new or changed)
// and the output at each step; breakpoints set in the editor's margin; crashes and endless loops end the recording where
// they happened. Needs the Docker runner, with the debugger in its sandbox image.
//   usage: node debugger.mjs        env: APP_URL (default http://localhost:5173), RUNNER_URL, SHOTS (screenshot dir)
import AxeBuilder from "@axe-core/playwright";
import { createSuite } from "./lib.mjs";

const t = createSuite({});
const { APP, check, shot } = t;

const PROGRAM = `#include <iostream>
#include <vector>
int square(int n) {
    return n * n;
}
int main() {
    std::vector<int> v{1, 2, 3};
    int total = 0;
    for (int x : v) {
        total += square(x);
    }
    std::cout << "total " << total << "\\n";
    return 0;
}
`;

async function setCode(page, text) {
  await page.evaluate((x) => navigator.clipboard.writeText(x), text);
  await page.locator(".pg .monaco-editor .view-lines").first().click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+V");
  await page.waitForFunction((x) => (JSON.parse(localStorage.getItem("zth.playground.v1") ?? "{}").code ?? "").replace(/\r\n/g, "\n") === x, text, { timeout: 5000 });
}

await t.launch();
try {
  const page = await t.newPage();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(APP).origin });
  await page.goto(`${APP}/#/playground`);
  await page.locator(".pg-page .monaco-editor").waitFor({ timeout: 30000 });
  const pg = page.locator(".pg");
  const status = pg.locator(".dbg [role=status]");
  const at = async () => ((await status.textContent()) ?? "").trim();
  const press = (action) => pg.locator(`.dbg-btn[data-action="${action}"]`).click();
  const vars = () => pg.locator(".dbg-vars .dbg-tree").first();
  const varText = async (name) => ((await vars().locator(":scope > li", { has: page.locator(`.name:text-is("${name}")`) }).first().textContent()) ?? "").replace(/[▸▾]/g, "").replace(/\s+/g, " ").trim();
  const output = async () => ((await pg.locator('.dbg-console[data-stream="stdout"]').textContent()) ?? "").trim();
  const debug = async (label = "⏯ Debug") => {
    await pg.getByRole("button", { name: label }).click();
    await pg.locator(".dbg, .pg-out .banner.error, .pg-out .problems").first().waitFor({ timeout: 60000 });
    if ((await pg.locator(".dbg").count()) === 0) throw new Error(`no debugger: ${(await pg.locator(".pg-out").textContent())?.slice(0, 300)}`);
  };

  /** Monaco paints decorations on its next frame: wait (briefly) for the count to settle at what is expected. */
  const settle = async (selector, want) => {
    const loc = page.locator(selector);
    for (let i = 0; i < 30 && (await loc.count()) !== want; i++) await page.waitForTimeout(100);
    return loc.count();
  };

  const debugButton = pg.getByRole("button", { name: "⏯ Debug" });
  check((await debugButton.count()) === 1, "the Playground has a Debug button next to Run (Docker runner)");
  const idle = (await pg.locator(".pg-out").textContent()) ?? "";
  check(/press Debug to step through/.test(idle), `the output pane says what Debug does and how to set a breakpoint (${idle.slice(0, 120)})`);

  // ---- record, open at the first line
  await setCode(page, PROGRAM);
  await debug();
  check(/^Step 1 of \d+: line 7 in main\.$/.test(await at()), `the debugger opens at the first line of main (${await at()})`);
  check((await settle(".pg .monaco-editor .dbg-line", 1)) === 1, "the current line is highlighted in the editor");
  check((await pg.getByRole("button", { name: "▶ Run" }).count()) === 0 && (await pg.getByRole("button", { name: "■ Stop debugging" }).count()) === 1, "while debugging, Run gives way to Stop debugging");
  check((await pg.locator(".dbg-vars").textContent())?.includes("None yet"), "no variables before the first declaration has run");
  check((await pg.locator('.dbg-btn[data-action="back"]').isDisabled()) && (await pg.locator('.dbg-btn[data-action="start"]').isDisabled()), "nothing to go back to at the first step");
  await shot(page, "debugger-start");

  // ---- step over: variables appear, marked new; their values change
  await press("over");
  check(/line 8 in main/.test(await at()), "Step over goes to the next line");
  check(/^v std::vector<int> = std::vector of length 3, capacity 3 new$/.test(await varText("v")), `the vector appears with its type and size, marked new (${await varText("v")})`);
  await vars().getByRole("button", { name: /^v std::vector/ }).click();
  const elements = await vars().locator("li li").allTextContents();
  check(elements.join("|").replace(/\s+/g, " ") === "[0] = 1|[1] = 2|[2] = 3", `expanding it shows the elements (${elements.join("|")})`);
  await press("over");
  check(/line 9 in main/.test(await at()) && (await vars().locator("li li").count()) === 3, "what is expanded stays expanded on the next step");
  check(/^total int = 0 new$/.test(await varText("total")), "total appears, marked new");

  // ---- step into a call, see the stack, step out
  for (let i = 0; i < 4 && !/line 10 in main/.test(await at()); i++) await press("over"); // the range-for line takes a step or two
  check(/line 10 in main/.test(await at()), `the loop body is next (${await at()})`);
  await page.keyboard.press("F11");
  check(/line 4 in square/.test(await at()), `F11 steps into the call (${await at()})`);
  const stack = (await pg.locator(".dbg-stack .dbg-frame").allTextContents()).map((s) => s.replace(/\s+/g, " ").trim());
  check(stack.join(" | ") === "square line 4 | main line 10", `the call stack shows square called from main (${stack.join(" | ")})`);
  check(/^n int = 1$/.test(await varText("n")), "the argument is shown");
  await pg.locator(".dbg-frame", { hasText: "main" }).click();
  check((await pg.locator(".dbg-vars h3").first().textContent())?.includes("in main") && /^total int = 0$/.test(await varText("total")), "selecting the caller shows its variables");
  check((await settle(".pg .monaco-editor .dbg-line.caller", 1)) === 1, "and marks the caller's line in the editor");
  await press("backOut");
  check(/line 10 in main/.test(await at()) && (await pg.locator(".dbg-stack .dbg-frame").count()) === 1, `Back out returns to the line that made the call (${await at()})`);
  await page.keyboard.press("F11");
  await page.keyboard.press("Shift+F11");
  check(/line (9|10) in main/.test(await at()) && (await pg.locator(".dbg-stack .dbg-frame").count()) === 1, `Shift+F11 steps out to main (${await at()})`);

  // ---- breakpoints: set in the margin, Continue stops there, output so far
  await pg.locator(".monaco-editor .line-numbers", { hasText: /^12$/ }).click();
  check((await settle(".pg .monaco-editor .dbg-bp", 1)) === 1, "clicking a line number sets a breakpoint (a red dot)");
  check(/Breakpoints: line 12/.test((await pg.locator(".dbg-bps").textContent()) ?? ""), "the breakpoints are listed above the debugger");
  await page.keyboard.press("F8");
  check(/line 12 in main/.test(await at()), `F8 continues to the breakpoint (${await at()})`);
  check(/^total int = 14/.test(await varText("total")), `the loop has run: total is 14 (${await varText("total")})`);
  check((await output()) === "(nothing yet)", "nothing printed yet");
  await press("over");
  check((await output()) === "total 14", `after the line runs, its output appears (${await output()})`);
  await press("back");
  check((await output()) === "(nothing yet)" && /line 12/.test(await at()), "Step back undoes it: the output is gone again");
  await page.keyboard.press("Shift+F8");
  check(/^Step 1 of/.test(await at()), "Shift+F8 goes back to the start when there is no earlier breakpoint");

  // ---- the end, the slider
  await press("end");
  check(/The program ended with exit code 0\./.test((await pg.locator(".dbg-end").textContent()) ?? ""), "at the end, how the program ended");
  const slider = pg.getByRole("slider", { name: "Step" });
  await slider.focus();
  await page.keyboard.press("Home");
  check(/^Step 1 of/.test(await at()), "the step slider moves through the recording with the keyboard");
  await shot(page, "debugger-breakpoint");

  // ---- accessibility of the debugger panel
  await press("over");
  await vars().getByRole("button", { name: /^v std::vector/ }).click().catch(() => {});
  const bad = (await new AxeBuilder({ page }).include(".pg-out").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  check(bad.length === 0, `the debugger has no serious accessibility problems${bad.length ? ": " + bad.map((v) => v.id).join(", ") : ""}`);

  // ---- watch expressions: evaluated at every step, followed forwards and backwards
  const watchBox = pg.getByLabel("Add a watch expression");
  const watchRows = pg.locator(".dbg-watch .dbg-tree > li");
  const watchText = async (n) => ((await watchRows.nth(n).locator(".dbg-leaf, .dbg-toggle").first().textContent()) ?? "").replace(/\s+/g, " ").trim();
  const addWatch = async (expr, want) => {
    await watchBox.fill(expr);
    await watchBox.press("Enter");
    for (let i = 0; i < 600 && (await watchRows.count()) !== want; i++) await page.waitForTimeout(100); // the run is recorded again
    await pg.locator(".dbg").waitFor({ timeout: 60000 });
  };
  await press("start");
  await watchBox.fill("total = 5");
  await watchBox.press("Enter");
  check(/only looks at the program/.test((await pg.locator(".dbg-watch-problem").textContent()) ?? ""), "a watch that would change the program is refused, with the reason");
  check((await watchRows.count()) === 0, "...and nothing is recorded again for it");
  await addWatch("x", 1);
  check(/^x = No symbol "x" in current context\.$/.test(await watchText(0)), `where a variable is not in scope, its watch says why it has no value (${await watchText(0)})`);
  await addWatch("total", 2);
  await addWatch("total * 2", 3);
  await addWatch("v.size()", 4);
  check(/^v\.size\(\) /.test(await watchText(3)) && !/No symbol/.test(await watchText(3)), `a call is evaluated too (${await watchText(3)})`);
  check(/^Step 1 of/.test(await at()), "adding watches recorded the run again and kept the place");
  await pg.getByRole("button", { name: "Run until total changes" }).click();
  check(/^total .*= 0/.test(await watchText(1)) && /total \* 2 .*= 0/.test(await watchText(2)), `Run until it changes goes to where total is set to 0 (${await watchText(1)})`);
  await pg.getByRole("button", { name: "Run until total changes" }).click();
  check(/^total .*= 1/.test(await watchText(1)) && /total \* 2 .*= 2/.test(await watchText(2)) && /changed/.test(await watchText(1)), `...then to the next change (inside square it has no value, which is not a change), which is marked (${await watchText(1)})`);
  await pg.getByRole("button", { name: "Go to where total last changed" }).click();
  check(/^total .*= 0/.test(await watchText(1)), "the other button goes back to the change before");
  await press("end");
  check(/^total .*= 14/.test(await watchText(1)) && /total \* 2 .*= 28/.test(await watchText(2)), `at the end the watches show the final values (${await watchText(1)})`);
  check(/^v\.size\(\) .*= 3$/.test(await watchText(3)), `...and a call into the program's own container answers (${await watchText(3)})`);
  check(await pg.getByRole("button", { name: "Run until total changes" }).isDisabled(), "there is no next change after the last one");
  await shot(page, "debugger-watch");
  await pg.getByRole("button", { name: "Stop watching total * 2" }).click();
  for (let i = 0; i < 600 && (await watchRows.count()) !== 3; i++) await page.waitForTimeout(100);
  await pg.locator(".dbg").waitFor({ timeout: 60000 });
  check((await watchRows.count()) === 3 && !(await pg.locator(".dbg-watch").textContent())?.includes("total * 2"), "a watch can be removed");
  check((await page.evaluate(() => localStorage.getItem("zth.debugger.watches"))) === '["x","total","v.size()"]', "the watches are kept for the next visit");

  // ---- conditional breakpoints and hit counts
  await pg.locator(".monaco-editor .line-numbers", { hasText: /^10$/ }).click();
  check((await settle(".pg .monaco-editor .dbg-bp", 2)) === 2, "a second breakpoint is set on the loop body");
  await pg.getByRole("button", { name: "Edit the breakpoint at line 10" }).click();
  const condBox = pg.getByLabel("Stop only when");
  await condBox.fill("x = 3");
  await pg.getByRole("button", { name: "Save" }).click();
  check(/only looks at the program/.test((await pg.locator(".dbg-bp-form [role=alert]").textContent()) ?? ""), "a condition that would change the program is refused");
  await condBox.fill("x == 3");
  await pg.getByRole("button", { name: "Save" }).click();
  await page.waitForTimeout(400);
  await pg.locator(".dbg").waitFor({ timeout: 60000 }); // a new condition: the run is recorded again
  check(/\(when x == 3\)/.test((await pg.locator(".dbg-bps").textContent()) ?? ""), `the list shows the condition (${(await pg.locator(".dbg-bps").textContent())?.trim()})`);
  check((await settle(".pg .monaco-editor .dbg-bp.cond", 1)) === 1, "a conditional breakpoint looks different in the margin");
  await press("start");
  await press("continue");
  check(/line 10 in main/.test(await at()) && /^x int = 3/.test(await varText("x")), `Continue stops at line 10 only when x == 3 (${await at()}; ${await varText("x")})`);
  await press("continue");
  check(/line 12 in main/.test(await at()), "...and then carries on to the next breakpoint");
  await pg.getByRole("button", { name: "Edit the breakpoint at line 10" }).click();
  await condBox.fill("");
  await pg.getByLabel("Stop from time number").fill("2");
  await pg.getByRole("button", { name: "Save" }).click();
  check(/from the 2nd time/.test((await pg.locator(".dbg-bps").textContent()) ?? "") && (await pg.locator(".dbg").count()) === 1, "a hit count needs no new recording");
  await press("start");
  await press("continue");
  check(/line 10 in main/.test(await at()) && /^x int = 2/.test(await varText("x")), `with a hit count of 2, Continue skips the first arrival (${await varText("x")})`);
  await pg.locator(".monaco-editor .line-numbers", { hasText: /^10$/ }).click();
  check((await settle(".pg .monaco-editor .dbg-bp", 1)) === 1, "clicking the line number removes the conditional breakpoint");

  // ---- print an expression once, at this step
  const printBox = pg.getByLabel("Print an expression");
  const printRows = pg.locator(".dbg-print .dbg-tree > li");
  const printText = async (n) => ((await printRows.nth(n).textContent()) ?? "").replace(/\s+/g, " ").trim();
  const waitPrints = async (want) => {
    for (let i = 0; i < 600 && (await printRows.count()) !== want; i++) await page.waitForTimeout(100);
    await pg.locator(".dbg").waitFor({ timeout: 60000 });
  };
  const watchesBefore = await watchRows.count();
  await printBox.fill("x = 5");
  await printBox.press("Enter");
  check(/only looks at the program/.test((await pg.locator("#dbg-print-problem").textContent()) ?? ""), "an expression that would change the program cannot be printed");
  await printBox.fill("x * 10");
  await printBox.press("Enter");
  await waitPrints(1);
  check(/^x \* 10 .*= 20 step \d+, main\.cpp:10/.test(await printText(0)), `printing records the run again and answers at the step it was asked at (${await printText(0)})`);
  check((await watchRows.count()) === watchesBefore, "...without adding a watch");
  await press("over");
  await printBox.fill("x * 10");
  await printBox.press("Enter");
  await waitPrints(2);
  check((await printRows.count()) === 2 && /step \d+/.test(await printText(0)), `printing it again answers from the recording, and both answers stay listed (${await printText(0)} / ${await printText(1)})`);
  await pg.getByRole("button", { name: "Watch x * 10" }).first().click();
  for (let i = 0; i < 600 && (await watchRows.count()) !== watchesBefore + 1; i++) await page.waitForTimeout(100);
  await pg.locator(".dbg").waitFor({ timeout: 60000 });
  check((await watchRows.count()) === watchesBefore + 1, "an answer can be turned into a watch");
  await pg.getByRole("button", { name: "Clear", exact: true }).click();
  check((await printRows.count()) === 0, "Clear empties the list of answers");
  await pg.getByRole("button", { name: "Stop watching x * 10" }).click();
  for (let i = 0; i < 600 && (await watchRows.count()) !== watchesBefore; i++) await page.waitForTimeout(100);
  await pg.locator(".dbg").waitFor({ timeout: 60000 });

  // ---- the editor is read-only while debugging; stopping gives it back
  check(await page.evaluate(() => document.querySelector(".pg .monaco-editor textarea")?.getAttribute("readonly") !== null), "the program cannot be edited while debugging");
  await pg.getByRole("button", { name: "■ Stop debugging" }).click();
  check((await pg.locator(".dbg").count()) === 0 && (await settle(".pg .monaco-editor .dbg-line", 0)) === 0, "Stop debugging closes the debugger and clears the current line");
  check((await settle(".pg .monaco-editor .dbg-bp", 1)) === 1, "the breakpoint stays for the next run");

  // ---- with a breakpoint set, Debug opens at it
  await debug();
  check(/line 12 in main/.test(await at()), `Debug opens at the first breakpoint (${await at()})`);
  await pg.locator(".dbg-bps").getByRole("button", { name: "Clear all" }).click();
  check((await settle(".pg .monaco-editor .dbg-bp", 0)) === 0, "Clear all removes the breakpoints");
  await pg.getByRole("button", { name: "■ Stop debugging" }).click();

  // ---- the memory view: where the values live, their bytes, and arrows from pointers
  await setCode(page, PROGRAM);
  await debug();
  check((await pg.locator(".mem").count()) === 0, "the memory view is off until it is asked for");
  await pg.getByLabel(/Memory view/).check();
  await page.waitForTimeout(400);
  await pg.locator(".mem").waitFor({ timeout: 60000 }); // the run is recorded again, with addresses and bytes
  await press("end");
  const memRow = (name) => pg.locator(".mem-row").filter({ has: page.locator(`.name:text-is("${name}")`) }).first();
  const memText = async (name) => `${((await memRow(name).textContent()) ?? "").replace(/\s+/g, " ").trim()} | ${(await memRow(name).locator(".mem-bytes").getAttribute("aria-label")) ?? ""}`;
  check(/4 bytes.*bytes 0e 00 00 00/.test(await memText("total")), `a variable shows its size and its bytes, lowest byte first: 14 is 0e 00 00 00 (${await memText("total")})`);
  check((await pg.locator(".mem-group.heap .mem-row").count()) >= 3 && /bytes 01 00 00 00/.test(await memText("v[0]")), `a vector's elements are in the heap group (${await memText("v[0]")})`);
  check((await pg.locator(".mem-group.stack .mem-title").first().textContent())?.includes("main"), "the stack group is named for the call");
  await pg.getByLabel(/Memory view/).uncheck();
  check((await pg.locator(".mem").count()) === 0, "switching it off hides it");
  await pg.getByLabel(/Memory view/).check();
  await pg.locator(".mem").waitFor();

  // pointers: arrows to the heap and to another variable
  await pg.getByRole("button", { name: "■ Stop debugging" }).click();
  await setCode(page, `int main() {
    int n = 258;
    int* p = new int(7);
    int* q = &n;
    *p = 8;
    int* z = nullptr;
    int total = n + *p + *q;
    delete p;
    return total & 0xff;
}
`);
  await debug();
  for (let i = 0; i < 12 && !/line 8 in main/.test(await at()); i++) await press("over");
  check(/line 8 in main/.test(await at()), `at the delete (${await at()})`);
  await pg.locator(".mem").waitFor();
  check((await pg.locator(".mem-arrows path[marker-end]").count()) === 2, `two arrows: p to the heap, q to n (${await pg.locator(".mem-arrows path[marker-end]").count()})`);
  check(/points to \*p/.test((await pg.getByRole("button", { name: /^p points to/ }).getAttribute("aria-label")) ?? ""), "each pointer says in words where it points");
  check(/points to nothing/.test((await pg.getByRole("button", { name: /^z points to/ }).getAttribute("aria-label")) ?? ""), "a null pointer points to nothing");
  check(/points to n/.test((await pg.getByRole("button", { name: /^q points to/ }).getAttribute("aria-label")) ?? ""), "a pointer to a local points to that variable");
  check(/bytes 08 00 00 00/.test(await memText("*p")) && (await pg.locator(".mem-row.changed").count()) >= 1, "the heap int holds 8, and what just changed is marked");
  await pg.getByRole("button", { name: /^p points to/ }).focus();
  check((await pg.locator(".mem-row.hot").count()) === 2, "focusing a pointer highlights it and what it points to");
  await shot(page, "debugger-memory");
  const axe = (await new AxeBuilder({ page }).include(".pg-out").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  check(axe.length === 0, `the memory view has no serious accessibility problems${axe.length ? ": " + axe.map((v) => v.id).join(", ") : ""}`);
  await pg.getByLabel(/Memory view/).uncheck();
  await pg.getByRole("button", { name: "■ Stop debugging" }).click();

  // ---- a crash ends the recording at the line that crashed
  await setCode(page, "struct Node { int value; Node* next; };\nint sum(Node* n) {\n    return n->value + sum(n->next);\n}\nint main() {\n    Node b{2, nullptr};\n    Node a{1, &b};\n    return sum(&a);\n}\n");
  await debug();
  await press("end");
  check(/line 3 in sum/.test(await at()) && /segmentation fault/.test((await pg.locator(".dbg-end").textContent()) ?? ""), "a crash ends at the line that crashed, explained");
  check(/^n Node \* = 0x0$/.test(await varText("n")), `with the null pointer that caused it (${await varText("n")})`);
  check((await pg.locator(".dbg-stack .dbg-frame").count()) === 4, "three calls of sum deep");
  check((await settle(".pg .monaco-editor .dbg-line.crash", 1)) === 1, "the crash line is marked in the editor");
  await shot(page, "debugger-crash");

  // ---- pointers and structs expand
  await press("start");
  await press("over");
  await press("over");
  await vars().getByRole("button", { name: /^a Node/ }).click();
  const fields = (await vars().locator("li li").allTextContents()).map((s) => s.replace(/\s+/g, " ").trim());
  check(fields[0] === "value = 1" && /^▸ ?next = 0x[0-9a-f]+$/.test(fields[1] ?? ""), `a struct shows its fields (${fields.join(" | ")})`);
  await vars().getByRole("button", { name: /^next = / }).click();
  check(/\*next = \{value = 2, next = 0x0\}/.test(((await vars().textContent()) ?? "").replace(/\s+/g, " ")), "a pointer expands to what it points at");
  await pg.getByRole("button", { name: "■ Stop debugging" }).click();

  // ---- an endless loop stops at the time limit, where it was
  await setCode(page, "int main() {\n    long n = 0;\n    while (true) {\n        ++n;\n    }\n}\n");
  await debug();
  await press("end");
  check(/time limit|stopped after 5,000 steps/.test((await pg.locator(".dbg-end").textContent()) ?? "") && /line [34] in main/.test(await at()), `an endless loop ends at a limit (time or steps), inside the loop (${await at()})`);
  await pg.getByRole("button", { name: "■ Stop debugging" }).click();

  // ---- a compile error shows the problems, not the debugger
  await setCode(page, "int main() {\n    int x = ;\n}\n");
  await pg.getByRole("button", { name: "⏯ Debug" }).click();
  await pg.locator(".pg-out [role=status]", { hasText: /did not compile/ }).waitFor({ timeout: 60000 });
  check((await pg.locator(".dbg").count()) === 0 && (await pg.locator(".problems").count()) === 1, "a program that does not compile shows its problems instead");
  await page.close();
} catch (e) {
  t.crashed(e);
}
await t.finish();
