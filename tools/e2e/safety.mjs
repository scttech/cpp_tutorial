// End-to-end checks for the Safety panel (static analysis, code-safety/): the quick checks while typing, the engines (clang-tidy,
// cppcheck in the Docker runner) on request and by themselves after a pause, markers in the editor, jumping to a finding,
// the standards chosen, the evidence report, and the limits on how often the engines run.
// Needs the Docker runner (with mode "analyze", in a sandbox image that has it).
//   usage: node safety.mjs   env: APP_URL (default http://localhost:5173), RUNNER_URL, SHOTS (screenshot dir)
import AxeBuilder from "@axe-core/playwright";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createSuite } from "./lib.mjs";

const t = createSuite({});
const { APP, check, shot } = t;

const UNSAFE = `#include <cstdio>
#include <cstdlib>
#include <cstring>
extern "C" char* gets(char*);  // removed from the standard library, so declared here for the check
int main() {
    char name[4];
    char* p = (char*)malloc(10);
    strcpy(name, "far too long");
    gets(name);
    return 0;
}
`;
const CLEAN = `#include <iostream>
#include <vector>
int main() {
    std::vector<int> v{1, 2, 3};
    std::cout << v.size() << "\\n";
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
const leftover = () => execFileSync("docker", ["ps", "-a", "--filter", "label=zth.sandbox=1", "-q"], { encoding: "utf8" }).split("\n").filter(Boolean).length;

await t.launch();
try {
  const page = await t.newPage({ acceptDownloads: true });
  const analyzeRuns = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/run") && (r.postData() ?? "").includes('"mode":"analyze"')) analyzeRuns.push(Date.now());
  });
  await page.goto(`${APP}/#/playground`);
  await page.locator(".pg-page .monaco-editor").waitFor({ timeout: 30000 });
  const pg = page.locator(".pg");
  const panel = pg.locator(".sf");
  const status = () => panel.locator("p[role=status]").textContent();

  check((await panel.count()) === 0, "the Safety panel is closed until asked for");
  await pg.getByRole("button", { name: "🛡 Safety" }).click();
  await panel.waitFor();
  check((await pg.getByRole("button", { name: "🛡 Safety" }).getAttribute("aria-pressed")) === "true", "the Safety button shows that it is on");

  // ---- quick checks, as you type (no runner round trip needed)
  await setCode(page, UNSAFE);
  await panel.locator(".sf-item", { hasText: "gets() cannot be used safely" }).first().waitFor({ timeout: 5000 });
  check((await panel.locator(".sf-item", { hasText: "Copy with no size limit" }).count()) === 1, "strcpy is flagged by the quick checks");
  check((await panel.locator(".sf-item", { hasText: "C-style cast" }).count()) === 1, "a C-style cast is flagged");
  check((await panel.locator(".sf-item", { hasText: "C memory functions" }).count()) === 1, "malloc is flagged");
  const getsItem = panel.locator(".sf-item", { hasText: "gets() cannot be used safely" }).first();
  check((await getsItem.locator('a[href*="cwe.mitre.org/data/definitions/242"]').count()) === 1, "a finding links to its CWE page");
  check((await getsItem.locator('a[href*="sei.cmu.edu/confluence/display/c/MSC24-C"]').count()) === 1, "a finding links to its CERT C rule");
  check((await pg.locator(".monaco-editor .squiggly-warning").count()) > 0, "findings are underlined in the editor");

  // ---- the engines, by themselves after a pause: clang-tidy and cppcheck see what patterns cannot
  await panel.locator(".sf-item", { hasText: "Write or read outside a buffer" }).waitFor({ timeout: 40000 });
  check(((await status()) ?? "").includes("finding"), "findings are counted");
  check((((await panel.locator("p.muted.small").first().textContent()) ?? "")).includes("Engines ran at"), "the panel says when the engines ran");
  const merged = panel.locator(".sf-item", { hasText: "Copy with no size limit" });
  await merged.getByRole("button", { name: /Why and how to fix/ }).click();
  const why = (await merged.locator(".sf-why").textContent()) ?? "";
  check(why.includes("Found by pattern, clang-tidy"), "one finding names every tool that reported it: " + why.slice(-120));
  check(((await merged.locator(".sf-why").textContent()) ?? "").includes("What to do."), "the explanation says what to do instead");
  const runsAfterFirst = analyzeRuns.length;
  check(runsAfterFirst === 1, `typing once started the engines once (${runsAfterFirst})`);

  // ---- jumping to a finding
  await panel.locator(".sf-item", { hasText: "gets() cannot be used safely" }).last().locator(".sf-go").click();
  const line = await page.evaluate(() => document.activeElement?.closest(".monaco-editor")?.querySelector(".current-line") ? 1 : 0);
  check(line === 1, "clicking a finding moves the editor there");

  // ---- standards: AUTOSAR and MISRA ids appear when chosen, and not when not
  check((await panel.locator('.sf-chip[title*="MISRA"]').count()) === 0, "with the CWE and CERT preset, no MISRA chips");
  await pg.getByLabel("Standards to check against").selectOption({ label: "MISRA C++:2023 and AUTOSAR C++14" });
  await panel.locator('.sf-chip[title*="AUTOSAR C++14 A18-5-1"]').first().waitFor({ timeout: 5000 });
  check((await panel.locator('.sf-chip[title*="SEI CERT"]').count()) === 0, "CERT ids are hidden when CERT is not selected");
  check((await panel.locator('.sf-chip[title*="MISRA C++:2023"]').count()) > 0, "MISRA C++:2023 ids show when selected");
  check((await panel.locator(".sf-item", { hasText: "Possible use of a null pointer" }).count()) === 0, "topics outside the selected standards are not listed");

  // ---- the evidence report
  await pg.getByLabel("Standards to check against").selectOption({ label: "DO-178C evidence (everything)" });
  await panel.locator(".sf-item").first().waitFor();
  const [download] = await Promise.all([page.waitForEvent("download"), pg.getByRole("button", { name: "Export report" }).click()]);
  check(/^safety-report-\d{4}-\d\d-\d\d\.md$/.test(download.suggestedFilename()), `the report downloads as ${download.suggestedFilename()}`);
  const report = await readFile(await download.path(), "utf8");
  check(report.includes("# Static analysis report") && report.includes("gets() cannot be used safely"), "the report lists the findings");
  check(report.includes("6.3.4.d") && report.includes("**not qualified**") && report.includes("TQL-5"), "the report maps findings to DO-178C objectives and says the tool is not qualified");
  check(report.includes("Source fingerprint") && !/\bis compliant\b/i.test(report), "the report fingerprints the source and does not claim compliance");

  // ---- clean code
  await pg.getByLabel("Standards to check against").selectOption({ label: "Security and bugs (CWE, CERT)" });
  await setCode(page, CLEAN);
  await panel.locator(".sf-item").first().waitFor({ state: "detached", timeout: 5000 });
  check((((await status()) ?? "")).includes("not a statement that the code is safe"), "clean code gets no findings, and no claim of safety");

  // ---- a burst of typing does not start a burst of runs
  const before = analyzeRuns.length;
  for (let i = 0; i < 4; i++) {
    await setCode(page, CLEAN + `// edit ${i}\n`);
    await page.waitForTimeout(600);
  }
  await page.waitForTimeout(9000);
  const burst = analyzeRuns.length - before;
  check(burst >= 1 && burst <= 2, `four edits in quick succession started ${burst} analysis run(s), not four`);

  // ---- Analyze by hand, and Check-as-I-type off
  await pg.getByLabel("Check as I type").uncheck();
  await setCode(page, CLEAN + "// manual\n");
  await page.waitForTimeout(4000);
  const idle = analyzeRuns.length;
  await pg.getByRole("button", { name: "Analyze" }).click();
  await page.waitForTimeout(1500);
  check(idle === analyzeRuns.length - 1, "with Check as I type off, nothing runs until Analyze is pressed");
  await page.getByText("Engines ran at").first().waitFor({ timeout: 30000 });

  // ---- remembered
  await page.reload();
  await page.locator(".pg-page .monaco-editor").waitFor({ timeout: 30000 });
  check((await page.locator(".pg .sf").count()) === 1, "the panel stays open after a reload");

  // ---- accessible
  await setCode(page, UNSAFE);
  await panel.locator(".sf-item").first().waitFor();
  await shot(page, "safety");
  const axe = await new AxeBuilder({ page }).include(".sf").analyze();
  check(axe.violations.length === 0, "the Safety panel has no accessibility violations" + (axe.violations.length ? ": " + axe.violations.map((v) => `${v.id} ${v.nodes[0]?.html.slice(0, 80)}`).join("; ") : ""));

  // ---- on a lesson page: the learner's own file is checked, squiggles show, and the panel sits above the results
  const lesson = await t.newPage();
  await lesson.goto(`${APP}/#/lesson/core.generics.test-out`);
  await lesson.locator(".monaco-editor").first().waitFor({ timeout: 30000 });
  await t.setFile(lesson, "max_by.hpp", '#include <cstring>\n#include <cstdlib>\ninline int f(const char* s) { char b[4]; strcpy(b, s); return atoi(b); }\n');
  const right = lesson.locator("section.right");
  await right.getByRole("button", { name: "🛡 Safety" }).click();
  await right.locator(".sf-item", { hasText: "Copy with no size limit" }).waitFor({ timeout: 10000 });
  check((await right.locator(".sf-item", { hasText: "atoi and friends hide errors" }).count()) === 1, "on a lesson page the learner's file is checked");
  check((await lesson.locator(".monaco-editor .squiggly-warning").count()) > 0, "and the findings are underlined in the lesson editor");
  check(((await right.locator(".sf-go").first().textContent()) ?? "").includes("max_by.hpp:"), "a lesson with several files names the file in each finding");
  await right.locator(".sf-item", { hasText: "Copy with no size limit" }).locator(".sf-go").click();
  check((await lesson.locator('[role=tab][aria-selected=true][id^="files-"]').textContent())?.startsWith("max_by.hpp") === true, "clicking a finding shows that file");

  check(leftover() === 0, "no sandbox containers are left behind");
} catch (e) {
  t.crashed(e);
}
await t.finish();
