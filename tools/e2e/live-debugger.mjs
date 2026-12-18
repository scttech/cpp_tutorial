// End-to-end checks for the LIVE debugger: the program runs under gdb on the runner and the page steps it. In the Playground:
// the button appears only when the runner offers it, stepping and Continue, typing the program's input while it waits, breakpoints
// set and removed while it is stopped, watches, gdb's console (and what it refuses), a crash, the program's end, a compile error,
// and the runner's container being gone afterwards. On a lesson page: the editor follows the stepping from file to file.
// Needs the Docker runner (with live debugging, in a sandbox image that has it).
//   usage: node live-debugger.mjs   env: APP_URL (default http://localhost:5173), RUNNER_URL, SHOTS (screenshot dir)
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createSuite } from "./lib.mjs";

const t = createSuite({});
const { APP, check, shot } = t;
const LESSON = "core.generics.test-out";
const SOLUTION = new URL("../../content/tracks/core/05-generic-programming/00-test-out-max-by/solution/max_by.hpp", import.meta.url);

const PROGRAM = `#include <iostream>
int square(int n) {
    return n * n;
}
int main() {
    int n = 0;
    std::cin >> n;
    int total = 0;
    for (int i = 1; i <= n; ++i) {
        total += square(i);
    }
    std::cout << "total " << total << "\\n";
    return 3;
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

/** The live containers the runner has now (the runner removes each one when its session ends). */
const liveContainers = () => execFileSync("docker", ["ps", "-a", "--filter", "label=zth.live=1", "-q"], { encoding: "utf8" }).split("\n").filter(Boolean).length;
async function containersGone(ms = 10000) {
  for (let i = 0; i < ms / 250 && liveContainers() > 0; i++) await new Promise((r) => setTimeout(r, 250));
  return liveContainers() === 0;
}

await t.launch();
try {
  const page = await t.newPage();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(APP).origin });
  await page.goto(`${APP}/#/playground`);
  await page.locator(".pg-page .monaco-editor").waitFor({ timeout: 30000 });
  const pg = page.locator(".pg");
  const live = pg.locator(".dbg-live");
  const liveButton = pg.getByRole("button", { name: "⚡ Live debug" });
  const status = () => pg.getByTestId("live-status");
  const at = async () => (((await status().textContent()) ?? "").trim());
  const press = (action) => pg.locator(`.dbg-btn[data-action="${action}"]`).click();
  const phase = (p, timeout = 60000) => pg.locator(`.dbg-live[data-phase="${p}"]`).waitFor({ timeout });
  const settle = async (selector, want) => {
    const loc = page.locator(selector);
    for (let i = 0; i < 30 && (await loc.count()) !== want; i++) await page.waitForTimeout(100);
    return loc.count();
  };
  const vars = () => pg.locator(".dbg-vars .dbg-tree").first();
  const varText = async (name) => ((await vars().locator(":scope > li", { has: page.locator(`.name:text-is("${name}")`) }).first().textContent()) ?? "").replace(/[▸▾]/g, "").replace(/\s+/g, " ").trim();
  const output = async () => ((await pg.locator('.dbg-console[data-stream="stdout"]').textContent()) ?? "").trim();
  const ask = async (text) => {
    await pg.getByLabel("Console command").fill(text);
    await pg.getByLabel("Console command").press("Enter");
  };

  await liveButton.waitFor({ timeout: 15000 });
  check((await liveButton.count()) === 1, "the Playground offers Live debug when the runner has it");

  // ---- start: compile, run to main, wait there
  await setCode(page, PROGRAM);
  await liveButton.click();
  await phase("paused");
  check(/Ready at the start of main at line 6/.test(await at()), `it waits at the start of main (${await at()})`);
  check((await pg.locator(".dbg-live-badge").count()) === 1, "a LIVE badge says this is not a recording");
  check((await pg.locator(".dbg-slider").count()) === 0 && (await pg.getByText(/Step \d+ of \d+/).count()) === 0, "there is no slider or step counter: a live program cannot be wound back");
  check((await pg.getByRole("button", { name: "▶ Run" }).count()) === 0 && (await pg.getByRole("button", { name: "■ Stop live debugging" }).count()) === 1, "Run gives way to Stop live debugging");
  check((await pg.locator(".dbg-stack .dbg-frame").count()) === 1 && (await settle(".pg .monaco-editor .dbg-line", 1)) === 1, "the call stack and the current line show where it is");
  check(await pg.locator('.dbg-btn[data-action="pause"]').isDisabled(), "Pause is off while the program is stopped");
  await shot(page, "live-start");

  // ---- a breakpoint set while it is stopped; Continue runs into the wait for input
  await pg.locator(".monaco-editor .line-numbers", { hasText: /^10$/ }).click();
  check((await settle(".pg .monaco-editor .dbg-bp", 1)) === 1, "a breakpoint can be set while the program is stopped");
  await press("continue");
  await phase("running");
  check(/Running/.test(await at()) && !(await pg.locator('.dbg-btn[data-action="next"]').isEnabled()) && (await pg.locator('.dbg-btn[data-action="pause"]').isEnabled()), "while it runs, only Pause is on");
  await pg.getByLabel("Send input to the running program").fill("3");
  await pg.getByLabel("Send input to the running program").press("Enter");
  await phase("paused");
  check(/Stopped at a breakpoint at line 10/.test(await at()), `typing the input lets it carry on, to the breakpoint (${await at()})`);
  check(/^i int = 1/.test(await varText("i")) && /^total int = 0/.test(await varText("total")), `the variables are live (${await varText("i")}; ${await varText("total")})`);

  // ---- the console
  await ask("print i * 10");
  const reply = pg.locator(".dbg-console-log li").last();
  await reply.locator(".dbg-console-reply").waitFor({ timeout: 15000 });
  check(/\$1 = 10/.test((await reply.textContent()) ?? ""), `the console prints an expression (${(await reply.textContent())?.trim()})`);
  await ask("x/2dw &n");
  await pg.locator(".dbg-console-log li").nth(1).locator(".dbg-console-reply").waitFor({ timeout: 15000 });
  check(/:\s+3\b/.test((await pg.locator(".dbg-console-log li").nth(1).textContent()) ?? ""), `x examines memory: n holds 3 (${(await pg.locator(".dbg-console-log li").nth(1).textContent())?.trim()})`);
  const before = await pg.locator(".dbg-console-log li").count();
  for (const bad of ["shell ls", "print i = 5", "python print(1)"]) {
    await ask(bad);
    check((await pg.locator("#live-console-problem").count()) === 1, `the console refuses "${bad}" before sending anything`);
  }
  check((await pg.locator(".dbg-console-log li").count()) === before, "refused lines are not added to the console's history");

  await shot(page, "live-paused");
  const bad = (await new AxeBuilder({ page }).include(".pg-out").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  check(bad.length === 0, `the live debugger has no serious accessibility problems${bad.length ? ": " + bad.map((v) => v.id).join(", ") : ""}`);

  // ---- stepping: into the call, out of it, over a line (the keys work too)
  await press("step");
  await page.waitForFunction(() => /At line 3|line 3/.test(document.querySelector('[data-testid="live-status"]')?.textContent ?? ""), null, { timeout: 15000 });
  check((await pg.locator(".dbg-stack .dbg-frame").count()) === 2 && /square/.test((await pg.locator(".dbg-stack .dbg-frame").first().textContent()) ?? ""), "Step into goes into square: the stack has two frames");
  check(/^n int = 1/.test(await varText("n")), `its argument is shown (${await varText("n")})`);
  await press("finish");
  await page.waitForFunction(() => document.querySelectorAll(".dbg-stack .dbg-frame").length === 1, null, { timeout: 15000 });
  check((await pg.locator(".dbg-stack .dbg-frame").count()) === 1, "Step out returns to main");
  await page.locator(".pg .monaco-editor .view-lines").first().click();
  await page.keyboard.press("F10");
  await page.waitForFunction(() => /line 9\b/.test(document.querySelector('[data-testid="live-status"]')?.textContent ?? ""), null, { timeout: 15000 });
  check(/line 9\b/.test(await at()), `F10 steps over a line from the editor, to the loop's next turn (${await at()})`);

  // ---- a watch, followed live
  await pg.getByLabel("Add a watch expression").fill("total");
  await pg.getByRole("button", { name: "Watch", exact: true }).click();
  await pg.locator(".dbg-watch .dbg-tree li").first().waitFor({ timeout: 15000 });
  check(/total/.test((await pg.locator(".dbg-watch .dbg-tree li").first().textContent()) ?? ""), "a watch is added without recording anything again");
  check((await pg.locator(".dbg-watch-acts .dbg-mini").count()) === 1, "a live watch can only be removed (there is no stepping back to where it changed)");

  // ---- breakpoint removed while stopped, then to the end
  await pg.locator(".monaco-editor .line-numbers", { hasText: /^10$/ }).click();
  check((await settle(".pg .monaco-editor .dbg-bp", 0)) === 0, "a breakpoint can be removed while the program is stopped");
  await press("continue");
  await phase("ended");
  check(/ended with exit code 3/.test((await live.textContent()) ?? ""), "the end of the program is reported with its exit code");
  check((await output()) === "total 14", `the program's output is shown (${await output()})`);
  await shot(page, "live-ended");
  await pg.getByRole("button", { name: "■ Stop live debugging" }).click();
  check((await pg.getByRole("button", { name: "▶ Run" }).count()) === 1 && (await pg.locator(".dbg-live").count()) === 0, "Stop returns to the editor");
  check(await containersGone(), "no container is left behind");

  // ---- a crash is shown where it happened
  await setCode(page, `int main() {\n    int* p = nullptr;\n    *p = 1;\n}\n`);
  await liveButton.click();
  await phase("paused");
  await press("continue");
  await page.waitForFunction(() => /SIGSEGV/.test(document.querySelector('[data-testid="live-status"]')?.textContent ?? ""), null, { timeout: 30000 });
  check((await settle(".pg .monaco-editor .dbg-line.crash", 1)) === 1, "a crash marks the line it happened at");
  await press("continue");
  await phase("ended");
  check(/crashed/.test((await live.textContent()) ?? ""), "carrying on ends the program with the crash");
  await pg.getByRole("button", { name: "■ Stop live debugging" }).click();

  // ---- a program that does not build
  await setCode(page, `int main() { int x = ; }`);
  await liveButton.click();
  await pg.locator(".banner.error", { hasText: "did not compile" }).waitFor({ timeout: 60000 });
  check((await pg.getByRole("button", { name: "■ Stop live debugging" }).count()) === 1, "a program that does not build says so, with the compiler's words");
  await pg.getByRole("button", { name: "■ Stop live debugging" }).click();
  check((await pg.locator(".banner.error", { hasText: "did not compile" }).count()) === 0 && (await liveButton.count()) === 1, "Stop clears it");

  // ---- the same program can be started again straight after stopping (the runner has one session per learner)
  await setCode(page, PROGRAM);
  await liveButton.click();
  await phase("paused");
  await pg.getByRole("button", { name: "■ Stop live debugging" }).click();
  await liveButton.click();
  await phase("paused");
  check(/Ready at the start of main/.test(await at()), "starting again right after stopping works (it waits for the old session to finish closing)");
  await pg.getByRole("button", { name: "■ Stop live debugging" }).click();

  // ---- leaving the page ends the session too
  await liveButton.click();
  await phase("paused");
  await page.goto("about:blank");
  check(await containersGone(), "closing the page removes the container");

  // ---- the recorded debugger is untouched
  await page.goto(`${APP}/#/playground`);
  await page.locator(".pg-page .monaco-editor").waitFor({ timeout: 30000 });
  await pg.getByRole("button", { name: "⏯ Debug" }).click();
  await pg.locator(".dbg").first().waitFor({ timeout: 60000 });
  check((await pg.locator(".dbg-slider").count()) === 1 && (await pg.locator(".dbg-live").count()) === 0, "Debug still records, with its slider and stepping back");
  await pg.getByRole("button", { name: "■ Stop debugging" }).click();

  // ---- a lesson: the editor follows the program from file to file
  const header = await readFile(SOLUTION, "utf8");
  const lesson = await t.newPage();
  await lesson.goto(`${APP}/#/lesson/${LESSON}`);
  await lesson.locator(".monaco-editor").first().waitFor({ timeout: 30000 });
  await t.setFile(lesson, "max_by.hpp", header);
  const right = lesson.locator("section.right");
  await right.getByRole("button", { name: "⚡ Live debug" }).click();
  await right.locator('.dbg-live[data-phase="paused"]').waitFor({ timeout: 60000 });
  check((await right.getByRole("button", { name: "■ Stop live debugging" }).count()) === 1 && (await right.getByRole("button", { name: "▶ Run" }).count()) === 0, "on a lesson page too, Run and Run Tests give way to Stop live debugging");
  const activeTab = async () => ((await lesson.locator('[role=tab][aria-selected=true][id^="files-"]').textContent()) ?? "").trim();
  check((await activeTab()).startsWith("main.cpp"), `the editor shows main.cpp, where the program is (${await activeTab()})`);
  for (let i = 0; i < 12 && !(await activeTab()).startsWith("max_by.hpp"); i++) {
    await right.locator('.dbg-btn[data-action="step"]').click();
    await right.locator('.dbg-live[data-phase="paused"]').waitFor({ timeout: 15000 });
  }
  check((await activeTab()).startsWith("max_by.hpp"), `Step into follows the call into the header's tab (${await activeTab()})`);
  await right.getByRole("button", { name: "■ Stop live debugging" }).click();
  check(await containersGone(), "the lesson's container is gone after Stop");

  // ---- a runner without live debugging (or the browser-only preview): no button
  const bare = await t.newPage();
  await bare.route("**/capabilities", (route) => route.fulfill({ json: { live: false }, headers: { "access-control-allow-origin": "*" } }));
  await bare.goto(`${APP}/#/playground`);
  await bare.locator(".pg-page .monaco-editor").waitFor({ timeout: 30000 });
  await bare.waitForTimeout(1500);
  check((await bare.getByRole("button", { name: "⏯ Debug" }).count()) === 1 && (await bare.getByRole("button", { name: "⚡ Live debug" }).count()) === 0, "when the runner does not offer live debugging, there is no Live debug button (Debug stays)");
} catch (e) {
  t.crashed(e);
}
await t.finish();
