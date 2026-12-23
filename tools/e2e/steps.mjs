// End-to-end checks for a lesson cut into steps (core.foundations.functions): the stepper, one step's text at a time, results that
// lead with the step on show, steps marked done (and remembered), moving between steps, and the whole lesson passing.
// Needs a runner (the Docker runner, or the in-browser one).
//   usage: node steps.mjs   env: APP_URL (default http://localhost:5173), RUNNER_URL, SHOTS (screenshot dir)
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { createSuite } from "./lib.mjs";

const t = createSuite({ track: "01-foundations/" });
const { APP, check, shot } = t;
const ID = "core.foundations.functions";
const DIR = new URL("../../content/tracks/core/01-foundations/05-functions/", import.meta.url);
// each function is its own file: writing only mean means writing only mean.cpp
const MEAN_CPP = await readFile(new URL("solution/mean.cpp", DIR), "utf8");

await t.launch();
try {
  const page = await t.newPage();
  await t.open(page, ID);
  const left = page.locator("aside.left");
  const nav = left.locator("nav.stepnav");
  const results = page.locator(".results .panel-body");
  const stepBtn = (name) => nav.getByRole("button", { name });
  const on = async () => ((await nav.locator("button[aria-current=step]").textContent()) ?? "").trim();
  // saved progress lives in IndexedDB (database "zth", key "progress")
  const saved = async () => {
    await page.waitForTimeout(400); // the store writes a moment after a run
    const all = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const open = indexedDB.open("zth", 1);
          open.onerror = () => resolve(null);
          open.onsuccess = () => {
            const get = open.result.transaction("kv").objectStore("kv").get("progress");
            get.onsuccess = () => resolve(get.result ?? null);
            get.onerror = () => resolve(null);
          };
        }),
    );
    return all?.lessons?.[ID] ?? null;
  };

  // ---- the stepper and one step's text at a time
  check((await nav.locator("ol > li").count()) === 6, "the lesson shows its five steps and 'Whole lesson'");
  check(/0 of 5 steps done/.test((await nav.textContent()) ?? ""), "it says how many steps are done");
  check(/mean: const&/.test(await on()), `it opens on the first step (${await on()})`);
  check((await left.getByText("Passing arguments: copy, reference").count()) === 1 && (await left.getByText("A read-only parameter that you still need sorted").count()) === 0, "the first step shows its own text and not the next step's");
  check((await left.getByText("How this lesson works").count()) === 1, "the introduction stays above the steps");
  check((await left.getByText("<!-- step").count()) === 0, "the step lines themselves are not shown");
  await shot(page, "steps-first");

  await stepBtn(/kind_of: overloading/).click();
  check(/kind_of/.test(await on()) && (await left.getByRole("heading", { name: "Overloading" }).count()) === 1 && (await left.getByText("Passing arguments: copy, reference").count()) === 0, "any step can be opened, in any order");
  const gap = await page.evaluate(() => document.querySelector("aside.left .stepnav").getBoundingClientRect().top - document.querySelector("aside.left .left-body").getBoundingClientRect().top);
  check(gap > -5 && gap < 60, `choosing a step scrolls the stepper to the top of the panel, with the step right under it (${Math.round(gap)}px from the top)`);
  check((await left.getByText(/method signature/).count()) === 1, "the overloading step names the signature (and the Java/C# 'method signature')");
  check((await left.locator(".step-pager button").count()) === 1 && /repeat: default arguments/.test((await left.locator(".step-pager button").textContent()) ?? "") && /←/.test((await left.locator(".step-pager button").textContent()) ?? ""), "a step has a Previous button, and the last one has no Next");

  await stepBtn("Whole lesson").click();
  check((await left.getByRole("heading", { name: "Overloading" }).count()) === 1 && (await left.getByText("Passing arguments: copy, reference").count()) === 1, "'Whole lesson' shows every step's text");

  // ---- each step shows only its own code
  const tabs = async () => (await page.locator('[id^="files-tab-"]').allTextContents()).map((x) => x.replace(/\s*\(read-only\)/, "").trim()).sort();
  const hasTabs = async (...names) => JSON.stringify(await tabs()) === JSON.stringify(names.sort());
  await stepBtn(/mean: const&/).click();
  check(await hasTabs("mean.cpp", "stats.hpp"), `the first step shows only mean.cpp and stats.hpp (${(await tabs()).join(", ")})`);
  const editorText = async () => (await page.locator(".monaco-editor .view-lines").first().innerText());
  await page.waitForTimeout(600);
  const body = (await editorText()).replace(/\u00a0/g, " ");
  check(/double mean/.test(body) && !/median|mode|kind_of|repeat/.test(body.replace(/Middle value[^.]*\./, "")), `and its editor holds only the mean function (${body.slice(0, 200)})`);
  await stepBtn(/median: a sorted copy/).click();
  check(await hasTabs("median.cpp"), `the median step shows only median.cpp (${(await tabs()).join(", ")})`);
  await stepBtn(/repeat: default arguments/).click();
  check(await hasTabs("main.cpp", "repeat.cpp", "repeat.hpp"), `the repeat step shows the header, the source and the demo main (${(await tabs()).join(", ")})`);
  await stepBtn("Whole lesson").click();
  check((await tabs()).length === 8, `'Whole lesson' shows every file (${(await tabs()).join(", ")})`);
  await stepBtn(/mean: const&/).click();

  // ---- results lead with the step on show
  await stepBtn(/mean: const&/).click();
  await page.getByRole("button", { name: /Run Tests/ }).click();
  await results.locator(".banner").first().waitFor({ timeout: 90000 });
  let banner = ((await results.locator(".banner").first().textContent()) ?? "").trim();
  check(/^mean: const&: 1 of 3 tests passed/.test(banner), `the results lead with the step on show (the placeholder returns 0.0, which is right for an empty vector) (${banner})`);
  check((await results.locator(".tests li").first().textContent())?.includes("mean:") === false, "inside a step the tests lose the step's prefix");
  check((await results.getByText("All steps").count()) === 1 && (await results.locator(".other-steps li").count()) === 5, "the results list where every step stands");
  check((await results.getByText("kind_of: overloading").count()) >= 1 && (await results.getByText(/\{1, 2, 3, 4\} is 2\.5/).count()) === 1, "only this step's tests are listed in full");
  await shot(page, "steps-results-first");

  // ---- write the first function only: that step is done, the others are not
  await t.setCode(page, MEAN_CPP, { exact: true });
  await page.getByRole("button", { name: /Run Tests/ }).click();
  await results.locator(".banner", { hasText: /Step done: mean/ }).first().waitFor({ timeout: 90000 });
  banner = ((await results.locator(".banner").first().textContent()) ?? "").trim();
  check(/Step done: mean: const&/.test(banner) && /Next: median: a sorted copy/.test(banner), `finishing a step says so and offers the next one (${banner})`);
  check(/1 of 5 steps done/.test((await nav.textContent()) ?? "") && (await nav.locator("button.done").count()) === 1, "the stepper marks it done");
  check((await left.getByText("You have passed this step.").count()) === 1, "the step's own page says it is passed");
  check((await results.locator(".other-steps li.t-pass").count()) === 1, "the other steps are not marked done");
  const progress = await saved();
  check(JSON.stringify(progress?.stepsDone) === JSON.stringify(["mean"]) && progress?.status !== "complete", `it is remembered, and the lesson is not complete yet (${JSON.stringify(progress?.stepsDone)}, ${progress?.status})`);
  check(progress?.bestTiers?.works === false, "tiers still need the whole lesson to pass");

  await results.getByRole("button", { name: /Next: median/ }).click();
  check(/median/.test(await on()) && (await left.getByText("A read-only parameter that you still need sorted").count()) === 1, "the Next button opens the next step");
  const banner2 = ((await results.locator(".banner").first().textContent()) ?? "").trim();
  check(/^median: a sorted copy: 2 of 6 tests passed/.test(banner2), `and the results follow it (the placeholder passes the empty and no-change checks) (${banner2})`);

  // ---- a new visit opens on the first step that is not done
  await page.reload();
  await page.locator(".monaco-editor").first().waitFor({ timeout: 30000 });
  check(/median/.test(await on()), `a later visit opens on the first step not done (${await on()})`);
  check(/1 of 5 steps done/.test((await nav.textContent()) ?? ""), "and still knows the first is done");

  // ---- the whole lesson
  await stepBtn("Whole lesson").click();
  for (const [name, text] of Object.entries(await t.solutionFiles("05-functions"))) await t.setFile(page, name, text);
  await page.getByRole("button", { name: /Run Tests/ }).click();
  await results.locator(".banner", { hasText: /All tests passed/ }).first().waitFor({ timeout: 90000 });
  await page.waitForTimeout(500);
  check(/Every step is done/.test((await nav.textContent()) ?? "") && (await nav.locator("button.done").count()) === 5, "with the reference solution every step is done");
  await stepBtn("Whole lesson").click();
  const all = ((await results.locator(".banner").first().textContent()) ?? "").trim();
  check(/All tests passed/.test(all), `the whole-lesson view shows every test (${all})`);
  const final = await saved();
  check(final?.status === "complete" && final?.bestTiers?.works === true && final?.bestTiers?.robust === true && final?.stepsDone?.length === 5, "the lesson is complete, with every step recorded");
  await shot(page, "steps-done");

  // ---- accessibility
  await stepBtn(/mean: const&/).click();
  const axe = await new AxeBuilder({ page }).include("aside.left").include(".results").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  check(axe.violations.length === 0, `no accessibility violations in the step view (${axe.violations.map((v) => v.id).join(", ")})`);
  for (const v of axe.violations) for (const n of v.nodes.slice(0, 4)) console.log("   ", v.id, n.target.join(" "), (n.failureSummary ?? "").split("\n").slice(1, 2).join(""));
} catch (e) {
  t.crashed(e);
}
await t.finish();
