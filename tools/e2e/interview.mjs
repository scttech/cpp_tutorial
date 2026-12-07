// End-to-end checks for Interview prep: the page and its tabs, a quiz set from chosen decks (through the warm-up page), an open
// question answered and self-graded, a behavioural prompt with saved notes, the coding list, and the Settings switch that keeps
// interview cards out of the daily warm-up.
//   usage: node interview.mjs        env: APP_URL (default http://localhost:5173), SHOTS (screenshot dir)
import { readFile, readdir } from "node:fs/promises";
import { createSuite } from "./lib.mjs";

const t = createSuite();
const { APP, check, shot } = t;

// the interview decks, from the content
const DIR = new URL("../../content/warmups/", import.meta.url);
const decks = [];
for (const f of (await readdir(DIR)).filter((n) => n.startsWith("interview-")).sort()) {
  for (const [, topic] of (await readFile(new URL(f, DIR), "utf8")).matchAll(/^  topic: "([^"]+)"/gm)) if (!decks.includes(topic)) decks.push(topic);
}

const idbProgress = (page) =>
  page.evaluate(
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
/** Poll the saved progress until `ok(progress)` holds (saves are debounced). */
async function until(page, ok, ms = 5000) {
  const end = Date.now() + ms;
  let p = null;
  while (Date.now() < end) {
    p = await idbProgress(page);
    if (p && ok(p)) return p;
    await page.waitForTimeout(150);
  }
  return p;
}

await t.launch();
try {
  const page = await t.newPage();
  await page.goto(`${APP}/#/`);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Interview prep" }).click();
  await page.getByRole("heading", { level: 1, name: "Interview prep" }).waitFor();
  check((await page.title()).startsWith("Interview prep"), `the page has its own title (${await page.title()})`);
  check((await page.getByRole("tab").count()) === 4, "four tabs: quiz, say it out loud, behavioural, coding");

  // ======================= quiz =======================
  const rows = page.locator(".deck-table tbody tr");
  check((await rows.count()) === decks.length, `the deck table lists the ${decks.length} decks`);
  const names = (await rows.locator("label").allTextContents()).map((s) => s.trim());
  check(JSON.stringify(names) === JSON.stringify(decks), `in order: ${names.join(", ")}`);
  check((await page.locator(".deck-table input[type=checkbox]:checked").count()) === decks.length, "all decks are chosen at first");
  await shot(page, "iv-quiz");
  await page.getByRole("button", { name: "Clear all" }).click();
  check(await page.getByRole("button", { name: /^Practise/ }).isDisabled(), "with no deck chosen, Practise is disabled");
  await page.getByRole("checkbox", { name: "Networking" }).check();
  await page.getByRole("button", { name: /^Practise 10/ }).click();
  await page.getByRole("heading", { name: "Interview practice" }).waitFor();
  check(/#\/warmup\?interview=Networking$/.test(page.url()), `the set runs on the warm-up page (${page.url().split("#")[1]})`);
  for (let i = 1; i <= 10; i++) {
    const head = (await page.locator(".warm-head").textContent()) ?? "";
    if (!head.includes(`Card ${i} of 10`) || !head.includes("Networking")) check(false, `card ${i}: ${head}`);
    await page.getByRole("button", { name: /I don.t know/ }).click();
    if (i === 1) {
      check(await page.locator("details.worked").evaluate((d) => d.open), "after a miss the worked solution is open");
      await shot(page, "iv-quiz-card");
    }
    await page.getByRole("button", { name: i < 10 ? "Next card" : "Finish" }).click();
  }
  check(true, "ten Networking cards in a row");
  await page.getByRole("heading", { name: "Interview practice done" }).waitFor();
  check((await page.getByRole("button", { name: "Another set" }).count()) === 1, "another set is offered");
  const saved = await until(page, (p) => Object.keys(p.reviews).filter((k) => k.startsWith("q:iv-net-")).length === 10);
  check(Object.keys(saved?.reviews ?? {}).filter((k) => k.startsWith("q:iv-net-")).length === 10, "the ten answers are scheduled like warm-up cards");
  check((saved?.weak?.["topic:Networking"]?.misses ?? 0) === 10, "and the misses count toward the Networking weak spot");
  await page.getByRole("button", { name: "Another set" }).click();
  await page.locator(".warm-head", { hasText: "Card 1 of 10" }).waitFor();
  check(true, "another set starts (the remaining new Networking cards)");
  await page.getByRole("link", { name: "Interview prep" }).first().click();
  const net = page.locator(".deck-table tbody tr", { hasText: "Networking" });
  await net.waitFor();
  const cells = (await net.locator("td").allTextContents()).map((s) => s.trim());
  check(cells[2] === "10" && cells[3] === "0", `the Networking row shows 10 seen, 0 mastered (${cells.join(" | ")})`);

  // ======================= say it out loud =======================
  await page.getByRole("tab", { name: "Say it out loud" }).click();
  await page.locator(".open-prompt").waitFor();
  check(/tab=open/.test(page.url()), "the tab is kept in the address");
  const q1 = (await page.locator(".open-prompt").textContent()) ?? "";
  check((await page.locator(".model-answer").count()) === 0, "the model answer is hidden until asked for");
  await page.getByRole("button", { name: "Show the model answer" }).click();
  check((await page.locator(".points li").count()) >= 2 && ((await page.locator(".model-answer").textContent()) ?? "").length > 200, "the key points and the model answer are shown");
  await shot(page, "iv-open");
  await page.getByRole("button", { name: "Missed it" }).click();
  const q2 = (await page.locator(".open-prompt").textContent()) ?? "";
  check(q2 !== q1, "grading moves on to the next question");
  await page.getByRole("button", { name: "Show the model answer" }).click();
  await page.getByRole("button", { name: "Partly" }).click();
  const p2 = await until(page, (p) => Object.keys(p.reviews).filter((k) => k.startsWith("o:")).length === 2);
  const open = Object.entries(p2?.reviews ?? {}).filter(([k]) => k.startsWith("o:"));
  check(open.length === 2 && open.every(([, r]) => r.box === 1), `the two graded questions are scheduled (${open.map(([k, r]) => `${k} box ${r.box}`).join(", ")})`);
  // a topic filter
  await page.getByLabel("Topic").selectOption("Security");
  await page.locator(".open-q .muted", { hasText: "Security" }).waitFor();
  check(true, "the topic filter shows only that deck's questions");
  await page.getByRole("button", { name: "Skip for now" }).click();
  check(true, "a question can be skipped");

  // ======================= behavioural =======================
  await page.getByRole("tab", { name: "Behavioural" }).click();
  check(((await page.locator(".star").textContent()) ?? "").includes("Situation"), "the STAR structure is explained");
  const items = page.locator("details.behavioural");
  check((await items.count()) >= 12, `the behavioural prompts are listed (${await items.count()})`);
  const first = items.first();
  await first.locator("summary").click();
  await first.locator("textarea").fill("S: the build broke. T: fix it. A: bisected. R: fixed in an hour.");
  await first.getByRole("button", { name: "I practised this out loud" }).click();
  check(await first.getByRole("button", { name: /Practised today/ }).isDisabled(), "practising marks it for today");
  const p3 = await until(page, (p) => Object.keys(p.interview?.notes ?? {}).length === 1);
  const id = await first.getAttribute("data-id");
  check(p3?.interview?.notes?.[id]?.startsWith("S: the build broke"), "the notes are saved with the progress");
  check(/^\d{4}-\d{2}-\d{2}$/.test(p3?.interview?.practised?.[id] ?? ""), "and the practised date");
  await shot(page, "iv-behavioural");
  await page.reload();
  await page.locator("details.behavioural").first().locator("summary").click();
  check((await page.locator("details.behavioural").first().locator("textarea").inputValue()).includes("bisected"), "the notes are there after a reload");
  check(((await page.locator("details.behavioural").first().locator("summary").textContent()) ?? "").includes("practised today"), "the summary says it was practised today");

  // ======================= coding =======================
  await page.getByRole("tab", { name: "Coding" }).click();
  await page.getByRole("heading", { name: "Coding problems" }).waitFor();
  const coding = await page.locator(".coding-list li").count();
  check(coding >= 1, `the coding problems are listed (${coding})`);
  if (coding) {
    await page.locator(".coding-list a").first().click();
    await page.locator(".monaco-editor").first().waitFor({ timeout: 30000 });
    check(/#\/lesson\/domain\.interview\./.test(page.url()), "a problem opens as a lesson");
  }
  await page.close();

  // ======================= Settings: keep interview cards out of the daily warm-up =======================
  const p4 = await t.newPage();
  await p4.goto(`${APP}/#/settings`);
  const box = p4.getByRole("checkbox", { name: "Include interview questions in the daily warm-up" });
  check(await box.isChecked(), "the switch is on by default");
  await box.uncheck();
  await until(p4, (p) => p.settings?.interviewDaily === false);
  await p4.goto(`${APP}/#/warmup`);
  const topics = [];
  for (let i = 1; i <= 5; i++) {
    await p4.locator(".warm-head", { hasText: `Card ${i} of 5` }).waitFor();
    topics.push(((await p4.locator(".warm-head .muted").textContent()) ?? "").split("·").pop().trim());
    await p4.getByRole("button", { name: /I don.t know/ }).click();
    await p4.getByRole("button", { name: i < 5 ? "Next card" : "Finish" }).click();
  }
  check(topics.every((x) => !decks.includes(x)), `with it off, the daily warm-up has no interview cards (${topics.join(", ")})`);
  await p4.goto(`${APP}/#/interview`);
  check(!((await p4.locator("main > p.muted").first().textContent()) ?? "").includes("mixed into the daily warm-up"), "and the Interview page no longer says they are");
  await p4.close();
} catch (e) {
  t.crashed(e);
}
await t.finish();
