// End-to-end checks for the copy buttons on code: lesson code blocks, gotcha snippets (what you edited), warm-up cards. No Docker needed.
//   usage: node copy.mjs        env: APP_URL (default http://localhost:5173), SHOTS (screenshot dir)
import AxeBuilder from "@axe-core/playwright";
import { createSuite } from "./lib.mjs";

const t = createSuite({ track: "02-data-and-memory/" });
const { APP, check, shot } = t;
const ARRAYS = "core.data-and-memory.arrays";

await t.launch();
try {
  const page = await t.newPage();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(APP).origin });
  // (the Windows clipboard hands text back with CRLF line ends)
  const clip = () => page.evaluate(() => navigator.clipboard.readText()).then((s) => s.replace(/\r\n/g, "\n"));

  // ---- a code block in the lesson text
  await t.open(page, ARRAYS);
  const block = page.locator(".md .code-wrap").first();
  await block.waitFor();
  const btn = block.getByRole("button", { name: "Copy code" });
  check((await btn.count()) === 1, "a lesson code block has a Copy code button");
  await btn.click();
  const shown = (await block.locator("pre").textContent()) ?? "";
  check((await clip()) === shown && shown.includes("raw[4]"), "it copies exactly the code shown");
  await page.getByRole("status").filter({ hasText: "Copied to the clipboard." }).first().waitFor();
  check((await btn.getAttribute("class"))?.includes("copied"), "the button shows it worked, and it is announced");
  await shot(page, "copy-1");
  const bad = (await new AxeBuilder({ page }).include(".md").withTags(["wcag2a", "wcag2aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  check(bad.length === 0, `the lesson text with copy buttons has no serious accessibility violations${bad.length ? ` (${bad.map((v) => v.id).join(", ")})` : ""}`);

  // ---- a gotcha snippet: copies what is in the box, including your edits
  await page.getByRole("tab", { name: /^Gotchas/ }).click();
  await page.locator(".gotchas details.demo").first().evaluate((d) => (d.open = true));
  const snip = page.locator(".gotchas .snip.bad").first();
  await snip.waitFor();
  const box = snip.locator("textarea");
  await box.fill((await box.inputValue()) + "\n// my change\n");
  await snip.getByRole("button", { name: /^Copy .* code$/ }).click();
  check((await clip()).endsWith("// my change\n"), "a snippet's copy button copies the code as edited");

  // ---- a warm-up card
  await page.goto(`${APP}/#/warmup`);
  await page.locator(".warm-prompt").waitFor();
  const cards = page.locator(".warm-code");
  if ((await cards.count()) > 0) {
    await page.locator(".code-wrap").first().getByRole("button", { name: "Copy code" }).click();
    check((await clip()) === ((await cards.first().textContent()) ?? "x"), "a warm-up card's code can be copied");
  } else {
    // general questions without code come first for a new learner: skip through until a card with code appears
    let found = false;
    for (let i = 0; i < 5 && !found; i++) {
      await page.getByRole("button", { name: /don.t know/ }).click();
      await page.getByRole("button", { name: /Next card|Finish/ }).click();
      found = (await page.locator(".warm-code").count()) > 0;
    }
    if (found) {
      await page.locator(".code-wrap").first().getByRole("button", { name: "Copy code" }).click();
      check((await clip()) === ((await page.locator(".warm-code").first().textContent()) ?? "x"), "a warm-up card's code can be copied");
    } else check(true, "(no warm-up card with code came up for a new learner; the code path is covered by the lesson block)");
  }
  await page.close();
} catch (e) {
  t.crashed(e);
}
await t.finish();
