// UI checks for Module 12 (Working in a Real Codebase): the file tree that replaces the tabs for projects with folders,
// and each lesson solved through the real UI with its reference solution.
//   usage: node module12.mjs        env: APP_URL (default http://localhost:5173), RUNNER_URL, SHOTS (screenshot dir)
import { createSuite } from "./lib.mjs";

const t = createSuite({ track: "12-working-in-a-real-codebase/" });
const { APP, check, shot, open, openFile, solve, newPage } = t;

await t.launch();

try {
  const page = await newPage();
  await page.goto(`${APP}/#/`);
  const module12 = page.locator("section.module").filter({ has: page.locator("h2", { hasText: "Working in a Real Codebase" }) });
  await module12.waitFor();
  check((await module12.locator(".lesson-list a").count()) >= 1, "Module 12 is listed on the home page");

  // ---------------- the file tree ----------------
  await open(page, "core.codebase.finding-your-way");
  const tree = page.getByRole("tree", { name: "Source files" });
  check(await tree.isVisible(), "a project with folders shows a file tree");
  check((await page.locator('.editor [role="tab"]').count()) === 0, "...instead of a row of file tabs");
  const folder = page.locator('[id="files-dir-tally"]');
  check((await folder.getAttribute("aria-expanded")) === "true", "the tally/ folder starts open");
  check((await page.locator(".file-tree .ro").count()) === 17, "every file except answers.txt is marked read-only");
  const selected = page.locator('[role="treeitem"][aria-selected="true"]');
  check(((await selected.textContent()) ?? "").trim() === "answers.txt", "the editable file is open first");
  check(((await page.locator(".ft-current").textContent()) ?? "").includes("answers.txt"), "the open file's path is shown above the editor");
  const panel = page.locator("#files-panel");
  check((await panel.getAttribute("aria-labelledby")) === "files-tab-answers.txt", "the editor is labelled by the open file's row");
  await shot(page, "m12-tree");

  // mouse: open a file in a folder
  await openFile(page, "tally/money.cpp");
  await page.waitForTimeout(150);
  check(((await page.locator(".ft-current").textContent()) ?? "").startsWith("tally/money.cpp"), "clicking a row opens that file");
  check(((await page.locator(".monaco-editor .view-lines").first().textContent()) ?? "").includes("parse_money"), "...and the editor shows it");
  check((await panel.getAttribute("aria-labelledby")) === "files-tab-tally/money.cpp", "...and the editor panel follows it");

  // keyboard: one tab stop, arrows move, Enter opens, Left/Right close and open a folder
  const focused = () => page.evaluate(() => document.activeElement?.id ?? "");
  await page.locator('[id="files-tab-tally/money.cpp"]').focus();
  check((await page.locator('.file-tree [tabindex="0"]').count()) === 1, "the tree is a single tab stop");
  await page.keyboard.press("ArrowDown");
  const next = await focused();
  check(next === "files-tab-tally/date.hpp", `ArrowDown moves to the next row (${next})`);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  check(((await page.locator(".ft-current").textContent()) ?? "").startsWith("tally/date.hpp"), "Enter opens the focused file");
  await page.keyboard.press("ArrowLeft");
  check((await focused()) === "files-dir-tally", "ArrowLeft on a file moves to its folder");
  await page.keyboard.press("ArrowLeft");
  check((await folder.getAttribute("aria-expanded")) === "false", "ArrowLeft on an open folder closes it");
  check((await page.locator('[id="files-tab-tally/money.cpp"]').count()) === 0, "...and hides its files");
  await page.keyboard.press("ArrowRight");
  check((await folder.getAttribute("aria-expanded")) === "true", "ArrowRight opens it again");
  await page.keyboard.press("ArrowRight");
  check((await focused()) === "files-tab-tally/commands.hpp", "ArrowRight on an open folder steps into its first file");
  await page.keyboard.press("End");
  check((await focused()) === "files-tab-main.cpp", "End jumps to the last row");
  await page.keyboard.press("Home");
  check((await focused()) === "files-dir-tally", "Home jumps to the first row (folders come first)");

  // the whole tree folds away and comes back
  const toggle = page.getByRole("button", { name: "Files" });
  await toggle.click();
  check((await toggle.getAttribute("aria-expanded")) === "false" && !(await tree.isVisible()), "the Files button hides the tree");
  await toggle.click();
  check((await toggle.getAttribute("aria-expanded")) === "true" && (await tree.isVisible()), "...and shows it again");

  // a read-only file cannot be typed into
  await openFile(page, "tally/budget.cpp");
  const before = await page.locator(".monaco-editor .view-lines").first().textContent();
  await page.locator(".monaco-editor .view-lines").first().click();
  await page.keyboard.type("oops");
  check((await page.locator(".monaco-editor .view-lines").first().textContent()) === before, "a read-only file in a folder cannot be edited");

  // ---------------- find in all files ----------------
  const search = page.getByRole("search", { name: "Find in all files" });
  const searchBtn = page.getByRole("button", { name: "Search", exact: true });
  const box = page.locator("#search-query");
  const summary = page.locator(".search-summary");
  await searchBtn.click();
  check(await search.isVisible(), "the Search button opens the search panel");
  check((await focused()) === "search-query", "...and puts the cursor in its box");
  check(!(await tree.isVisible()), "...in place of the file tree");
  check(((await summary.textContent()) ?? "").includes("Type to search"), "an empty search says what to do");
  await box.fill("check(");
  const files = await page.locator(".search-file").allTextContents();
  check(files.length === 3 && files.some((f) => f.includes("tally/budget.cpp")) && files.some((f) => f.includes("tally/report.cpp")) && files.some((f) => f.includes("tally/budget.hpp")),
    `searching check( finds the declaration, the definition and the one caller (${files.map((f) => f.trim()).join(" | ")})`);
  check(/5? ?results? in 3 files|3 results in 3 files/.test((await summary.textContent()) ?? ""), `the summary counts them: ${(await summary.textContent())?.trim()}`);
  check((await page.locator(".search-hit mark").first().textContent()) === "check(", "the match is marked in each result");
  await shot(page, "m12-search");

  // a result opens its file with the match selected
  await page.locator(".search-results section").filter({ hasText: "tally/report.cpp" }).locator(".search-hit").first().click();
  await page.waitForTimeout(300);
  const openedByHit = ((await page.locator(".ft-current").textContent()) ?? "").trim();
  check(openedByHit.startsWith("tally/report.cpp"), `clicking a result opens that file (${openedByHit})`);
  check((await page.locator(".monaco-editor .selected-text").count()) > 0, "...and selects the match in the editor");

  // match case and whole word narrow the search
  await searchBtn.click();
  await box.fill("ledger");
  const count = async () => Number(/(\d+) results?/.exec((await summary.textContent()) ?? "")?.[1] ?? 0);
  const loose = await count();
  await page.getByLabel("Match case").check();
  const exact = await count();
  check(loose > exact && exact > 0, `Match case finds fewer results (${loose} -> ${exact})`);
  await page.getByLabel("Match case").uncheck();
  await box.fill("Ledger::add");
  check((await count()) >= 1, "a query with punctuation is searched as plain text");
  await box.fill("add");
  const anywhere = await count();
  await page.getByLabel("Whole word").check();
  const words = await count();
  check(anywhere > words && words > 0, `Whole word skips matches inside longer names (${anywhere} -> ${words})`);
  await page.getByLabel("Whole word").uncheck();
  await box.fill("zzzzqqq");
  check(((await summary.textContent()) ?? "").includes("No results"), "no match says so");

  // keyboard: Ctrl+Shift+F from the editor, with a selection, searches for it; Files brings the tree back
  await page.getByRole("button", { name: "Files", exact: true }).click();
  await openFile(page, "tally/money.cpp");
  await page.waitForTimeout(150);
  await page.locator(".monaco-editor .view-lines").first().click();
  await page.keyboard.press("Control+Shift+F");
  check((await focused()) === "search-query", "Ctrl+Shift+F in the editor opens search");
  await page.getByRole("button", { name: "Files", exact: true }).click();
  check(await tree.isVisible(), "the Files button brings the tree back");
  await searchBtn.click();
  check((await box.inputValue()) === "zzzzqqq", "the search box keeps its text while the tree is shown");

  // ---------------- the lessons ----------------
  const fresh = await newPage();
  await solve(fresh, "core.codebase.finding-your-way", "01-finding-your-way-around", "Finding your way around");
  await solve(fresh, "core.codebase.fix-a-bug", "02-fix-a-bug-from-an-issue", "Fix a bug from an issue");
  await solve(fresh, "core.codebase.add-a-feature", "03-add-a-feature-without-breaking-the-api", "Add a feature without breaking the API");
  await solve(fresh, "core.codebase.characterization-tests", "04-characterization-tests", "Characterization tests");
  await solve(fresh, "core.codebase.modernize-legacy", "05-modernize-the-legacy-code", "Modernize the legacy code");
  await solve(fresh, "core.codebase.crash-report", "06-debug-a-crash-report", "Debug a crash report");
  await solve(fresh, "core.codebase.review-a-pr", "07-review-a-pull-request", "Review a pull request");
  await solve(fresh, "core.codebase.sprint-week", "08-sprint-week", "Capstone: a sprint week", { exact: true });
} catch (e) {
  t.crashed(e);
}
await t.finish();
