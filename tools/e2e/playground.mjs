// End-to-end checks for the playground: the floating button and drawer, running code (output, input, compile errors with a jump to the line,
// a sanitizer report), saving across reloads, the full page, and "Open in playground" from a lesson's code block. Needs the Docker runner.
//   usage: node playground.mjs        env: APP_URL (default http://localhost:5173), SHOTS (screenshot dir)
import AxeBuilder from "@axe-core/playwright";
import { createSuite } from "./lib.mjs";

const t = createSuite({ track: "02-data-and-memory/" });
const { APP, check, shot } = t;
const RUNNER = process.env.RUNNER_URL ?? "http://localhost:8080";

/** Replace the playground program by pasting it, as a learner would (typed text would get Monaco's auto-closing brackets). */
async function setCode(page, text) {
  await page.evaluate((t) => navigator.clipboard.writeText(t), text);
  await page.locator(".pg .monaco-editor .view-lines").first().click();
  await page.keyboard.press("Escape"); // close any suggestion popup first
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+V");
  await page.waitForFunction((t) => (JSON.parse(localStorage.getItem("zth.playground.v1") ?? "{}").code ?? "").replace(/\r\n/g, "\n") === t, text, { timeout: 5000 });
}
async function runAndWait(page) {
  await page.locator(".pg").getByRole("button", { name: "▶ Run" }).click();
  await page.locator(".pg-out [role=status]", { hasText: /Exit code|did not compile|Stopped|Ended by/ }).waitFor({ timeout: 60000 });
  return (await page.locator(".pg-out").textContent()) ?? "";
}

await t.launch();
try {
  const page = await t.newPage();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(APP).origin });
  // When the app is served from another port than the runner allows (a second dev server), let the runner's answers through.
  if (new URL(APP).port !== "5173") {
    await page.route(`${RUNNER}/**`, async (route) => {
      const cors = { "access-control-allow-origin": new URL(APP).origin, "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, OPTIONS" };
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      const r = await route.fetch();
      return route.fulfill({ response: r, headers: { ...r.headers(), ...cors } });
    });
  }

  // ---- the button and the drawer
  await page.goto(`${APP}/#/`);
  const fab = page.getByRole("button", { name: "Playground" });
  await fab.waitFor();
  check(true, "a floating Playground button is on Home");
  await fab.click();
  const drawer = page.getByRole("complementary", { name: "Playground" });
  await drawer.waitFor();
  await drawer.locator(".monaco-editor").waitFor({ timeout: 30000 });
  await page.waitForFunction(() => /Hello.from.the.playground/.test(document.querySelector(".pg .view-lines")?.textContent ?? ""), null, { timeout: 10000 });
  check(true, "it opens a drawer with a starter program");
  check((await page.evaluate(() => getComputedStyle(document.getElementById("root")).marginRight)) !== "0px", "the page underneath makes room for the drawer");

  // ---- run: output
  let out = await runAndWait(page);
  check(/Exit code 0/.test(out) && /Hello from the playground/.test(out), "Run compiles and shows the program's output");

  // ---- input
  await setCode(page, '#include <iostream>\n#include <string>\nint main() {\nstd::string name;\nstd::cin >> name;\nstd::cout << "Hi " << name << "\\n";\n}\n');
  await drawer.locator("summary", { hasText: "Program input" }).click();
  await drawer.getByLabel("Program input (stdin)").fill("Ada");
  out = await runAndWait(page);
  check(/Hi Ada/.test(out), "the program reads what is typed as its input");

  // ---- a compile error: friendly text, and a jump to the line
  await setCode(page, "#include <iostream>\nint main() {\nint x = 5\nstd::cout << x;\n}\n");
  out = await runAndWait(page);
  check(/did not compile/.test(out) && (await drawer.locator(".problems .prob.error").count()) >= 1, "a compile error is listed");
  await drawer.locator(".problems .prob.error").first().click();
  check(await page.evaluate(() => document.activeElement?.closest(".pg .monaco-editor") !== null), "clicking it puts the cursor in the editor at the line");
  await shot(page, "pg-1-error");

  // ---- a sanitizer
  await drawer.getByLabel("Run-time checks").selectOption("address");
  await setCode(page, "int main() {\nint* p = new int(5);\ndelete p;\nreturn *p;\n}\n");
  out = await runAndWait(page);
  check(/after it was freed|use-after-free/i.test(out), `with Memory + UB checks a use-after-free is reported in plain words (${out.replace(/\s+/g, " ").slice(0, 300)})`);

  // ---- Ctrl+Enter, saved across a reload, and the standard
  await drawer.getByLabel("Run-time checks").selectOption("none");
  await drawer.getByLabel("C++ standard").selectOption("c++23");
  await setCode(page, '#include <iostream>\nint main() { std::cout << "kept\\n"; }\n');
  await page.keyboard.press("Control+Enter");
  await page.locator(".pg-out [role=status]", { hasText: "Exit code" }).waitFor({ timeout: 60000 });
  check(/kept/.test((await drawer.locator(".pg-out").textContent()) ?? ""), "Ctrl+Enter runs it");
  await page.waitForTimeout(500);
  await page.reload();
  await page.getByRole("complementary", { name: "Playground" }).locator(".monaco-editor").waitFor({ timeout: 30000 });
  check(/kept/.test((await page.locator(".pg .view-lines").textContent()) ?? ""), "the program and the open drawer survive a reload");
  check((await page.getByLabel("C++ standard").inputValue()) === "c++23", "so do the options");

  // ---- accessibility of the drawer, then close with the button; focus goes back to the floating button
  const bad = (await new AxeBuilder({ page }).include(".pg-drawer").exclude(".monaco-editor").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  for (const v of bad) console.log(`   ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`);
  check(bad.length === 0, "the drawer has no serious accessibility violations");
  await page.getByRole("button", { name: "Close the playground" }).click();
  await page.getByRole("complementary", { name: "Playground" }).waitFor({ state: "detached" });
  check(await page.getByRole("button", { name: "Playground" }).evaluate((e) => e === document.activeElement), "closing returns the focus to the floating button");

  // ---- open in playground from a lesson's code block (asks before replacing the program: the harness accepts)
  await t.open(page, "core.data-and-memory.arrays");
  const block = page.locator(".md .code-wrap.two").first();
  await block.waitFor();
  const blockText = (await block.locator("pre").textContent()) ?? "";
  await block.getByRole("button", { name: "Open in playground" }).click();
  await page.getByRole("complementary", { name: "Playground" }).locator(".monaco-editor").waitFor({ timeout: 30000 });
  check(((await page.locator(".pg .view-lines").textContent()) ?? "").replace(/\s+/g, "").includes(blockText.replace(/\s+/g, "").slice(0, 25)), "Open in playground loads that code");
  check(/no main\(\)/.test((await page.locator(".pg-note").textContent().catch(() => "")) ?? ""), "a fragment without main() says it cannot run as it is");
  check((await page.locator(".lesson").count()) === 1 && (await page.locator(".lesson .monaco-editor").count()) >= 1, "the lesson stays open beside the playground");
  await shot(page, "pg-2-lesson");

  // ---- the full page
  await page.getByRole("link", { name: "Full page" }).click();
  await page.locator(".pg-page .monaco-editor").waitFor({ timeout: 30000 });
  check(/Playground/.test(await page.title()) && (await page.getByRole("button", { name: "Playground" }).count()) === 0, "Full page opens #/playground (no floating button there)");
  await page.close();
} catch (e) {
  t.crashed(e);
}
await t.finish();
