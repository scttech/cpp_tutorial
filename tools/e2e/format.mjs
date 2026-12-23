// End-to-end checks for code styles: the Settings picker and its live preview, the Format button and Shift+Alt+F in a lesson and in the
// playground, the editor's indent following the style, "format when I press Run", and a lesson that grades layout itself.
// Needs the Docker runner (Run Tests is used once). Formatting itself runs in the browser (clang-format as WebAssembly).
//   usage: node format.mjs   env: APP_URL (default http://localhost:5173), RUNNER_URL, SHOTS (screenshot dir)
import { createSuite } from "./lib.mjs";

const t = createSuite({ track: "01-foundations/" });
const { APP, check, shot, open, setCode } = t;
const RUNNER = process.env.RUNNER_URL ?? "http://localhost:8080";
const MESSY = '#include <iostream>\nint  main( ){int* p=nullptr;if(p){std::cout<<"x";}else{return 0;}}\n';
const text = async (page) => ((await page.locator(".monaco-editor .view-lines").first().innerText()) ?? "").replace(/\u00a0/g, " ");
const setStyle = async (page, label) => {
  await page.goto(`${APP}/#/settings`);
  await page.getByRole("radio", { name: new RegExp(`^${label}`) }).check();
};
const formatted = async (page, re) => {
  await page.waitForFunction(
    (src) => new RegExp(src).test((document.querySelector(".monaco-editor .view-lines")?.innerText ?? "").replace(/\u00a0/g, " ")),
    re.source,
    { timeout: 30000 },
  );
};

await t.launch();
try {
  const page = await t.newPage();
  // a second dev server may be on another port than the runner allows
  if (new URL(APP).port !== "5173") {
    await page.route(`${RUNNER}/**`, async (route) => {
      const cors = { "access-control-allow-origin": new URL(APP).origin, "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST, OPTIONS" };
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      const r = await route.fetch();
      return route.fulfill({ response: r, headers: { ...r.headers(), ...cors } });
    });
  }

  // ---------------- Settings: the picker and its preview ----------------
  await page.goto(`${APP}/#/settings`);
  const radios = page.getByRole("radio", { name: /^(Google|LLVM|Mozilla|WebKit|Microsoft|GNU|Stroustrup)/ });
  check((await radios.count()) === 7, "Settings offers seven code styles");
  check(await page.getByRole("radio", { name: /^Google/ }).isChecked(), "Google is the default");
  const preview = page.locator(".style-preview");
  await page.waitForFunction(() => /int\* ptr;/.test(document.querySelector(".style-preview")?.textContent ?? ""), null, { timeout: 60000 });
  check(true, "the preview shows Google's layout (int* ptr)");
  await page.getByRole("radio", { name: /^LLVM/ }).check();
  await page.waitForFunction(() => /int \*ptr;/.test(document.querySelector(".style-preview")?.textContent ?? ""), null, { timeout: 15000 });
  check(true, "choosing LLVM changes the preview (int *ptr)");
  await page.getByRole("radio", { name: /^Microsoft/ }).check();
  await page.waitForFunction(() => /bonus\)\n\{/.test(document.querySelector(".style-preview")?.textContent ?? ""), null, { timeout: 15000 });
  check(true, "Microsoft puts the opening brace on its own line");
  await shot(page, "format-settings");
  await page.reload();
  check(await page.getByRole("radio", { name: /^Microsoft/ }).isChecked(), "the choice is remembered after a reload");
  check(((await preview.getAttribute("aria-label")) ?? "") !== "", "the preview is labelled");

  // ---------------- a lesson: the Format button ----------------
  await setStyle(page, "Google");
  await open(page, "core.foundations.hello-world");
  await setCode(page, MESSY);
  await page.getByRole("button", { name: "Format", exact: true }).click();
  await formatted(page, /int\* p = nullptr;/);
  let body = await text(page);
  check(/int main\(\) \{/.test(body) && /\} else \{/.test(body), "Format (Google): spacing, braces on the line, else cuddled");

  // the same messy code in another style
  await setStyle(page, "Microsoft");
  await open(page, "core.foundations.hello-world");
  await setCode(page, MESSY);
  await page.getByRole("button", { name: "Format", exact: true }).click();
  await formatted(page, /int \*p = nullptr;/);
  body = await text(page);
  check(/int main\(\)\n\{/.test(body), "Format (Microsoft): the brace goes on its own line");
  await shot(page, "format-microsoft");

  // the keyboard shortcut formats the file you are in
  await setStyle(page, "LLVM");
  await open(page, "core.foundations.hello-world");
  await setCode(page, MESSY);
  await page.locator(".monaco-editor .view-lines").first().click();
  await page.keyboard.press("Shift+Alt+F");
  await formatted(page, /int \*p = nullptr;/);
  check(true, "Shift+Alt+F formats the open file");

  // the editor's indent follows the style: Enter after a brace indents by the style's width (2 for Google, 4 for WebKit)
  const indentAfterBrace = async (label) => {
    await setStyle(page, label);
    await open(page, "core.foundations.hello-world");
    await setCode(page, "int main() {");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText("x;");
    return /^( *)x;/m.exec(await text(page))?.[1].length;
  };
  check((await indentAfterBrace("Google")) === 2, "the editor indents by 2 spaces under Google");
  check((await indentAfterBrace("WebKit")) === 4, "the editor indents by 4 spaces under WebKit");

  // ---------------- format when I press Run ----------------
  await setStyle(page, "Google");
  const wants = page.getByRole("checkbox", { name: /Format my code when I press Run/ });
  check(!(await wants.isChecked()), "format-on-run is off by default");
  await wants.check();
  await open(page, "core.foundations.hello-world");
  await setCode(page, MESSY);
  await page.getByRole("button", { name: /^▶ Run$/ }).click();
  await formatted(page, /int\* p = nullptr;/);
  check(true, "with format-on-run, pressing Run formats the code first");
  await page.locator(".results .panel-body", { hasText: /plain run|did not compile|tests passed/ }).first().waitFor({ timeout: 60000 });
  check(true, "…and the run still happens");
  await page.goto(`${APP}/#/settings`);
  await page.getByRole("checkbox", { name: /Format my code when I press Run/ }).uncheck();

  // ---------------- live style hints ----------------
  await setStyle(page, "Google");
  await open(page, "core.foundations.hello-world");
  const waves = page.locator(".monaco-editor .squiggly-info");
  check((await waves.count()) === 0, "opening a file shows no style hints until you change something");
  await setCode(page, "#include <iostream>\nint main(){\nstd::cout<<1;\n}\n");
  await waves.first().waitFor({ timeout: 30000 });
  check(true, "typing code the style would lay out differently underlines it");
  await shot(page, "format-hints");
  // the quick fix: put the cursor on the first marked line, Ctrl+., take "Fix the style here"
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("ArrowDown"); // line 2: int main(){
  await page.keyboard.press("Control+.");
  const fix = page.getByRole("option", { name: /Fix the style here/ }).or(page.getByText("Fix the style here"));
  await fix.first().waitFor({ timeout: 15000 });
  check(true, "Ctrl+. offers 'Fix the style here' (and the whole-file fix)");
  check((await page.getByText("Format the whole file").count()) > 0, "…and 'Format the whole file'");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => /int main\(\) \{/.test((document.querySelector(".monaco-editor .view-lines")?.innerText ?? "").replace(/\u00a0/g, " ")), null, { timeout: 15000 });
  check(true, "accepting the fix rewrites that line in the style");
  await page.waitForFunction(() => document.querySelectorAll(".monaco-editor .squiggly-info").length < 2, null, { timeout: 15000 });

  // after a full format nothing is underlined any more
  await page.keyboard.press("Shift+Alt+F");
  await page.waitForFunction(() => document.querySelectorAll(".monaco-editor .squiggly-info").length === 0, null, { timeout: 15000 });
  check(true, "once the code is formatted, the underlines go away");

  // the setting turns them off
  await setCode(page, "int  main( ){return 0;}\n");
  await waves.first().waitFor({ timeout: 30000 });
  await page.goto(`${APP}/#/settings`);
  await page.getByRole("checkbox", { name: /Underline code that differs/ }).uncheck();
  await open(page, "core.foundations.hello-world");
  await setCode(page, "int  main( ){return 1;}\n");
  await page.waitForTimeout(2500);
  check((await waves.count()) === 0, "with the setting off, nothing is underlined");
  await page.goto(`${APP}/#/settings`);
  await page.getByRole("checkbox", { name: /Underline code that differs/ }).check();

  // ---------------- a lesson that grades layout with its own format file ----------------
  await open(page, "core.codebase.sprint-week");
  const btn = page.getByRole("button", { name: "Format", exact: true });
  check(await btn.isDisabled(), "Format is disabled where the lesson grades the layout itself");
  check(/format file/.test((await btn.getAttribute("title")) ?? ""), "…and its tooltip says why");

  // ---------------- the playground ----------------
  await page.goto(`${APP}/#/`);
  await page.getByRole("button", { name: "Playground" }).click();
  const drawer = page.getByRole("complementary", { name: "Playground" });
  await drawer.locator(".monaco-editor").waitFor({ timeout: 30000 });
  await drawer.locator(".monaco-editor .view-lines").first().click();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText(MESSY);
  await drawer.getByRole("button", { name: "Format", exact: true }).click();
  await page.waitForFunction(() => /int\* p = nullptr;/.test((document.querySelector(".pg .view-lines") )?.innerText.replace(/\u00a0/g, " ") ?? ""), null, { timeout: 30000 });
  check(true, "the playground has a Format button too");
} catch (e) {
  t.crashed(e);
}
await t.finish();
