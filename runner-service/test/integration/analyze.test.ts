// Requires Docker and the `zth-sandbox` image. Mode "analyze" (static analysis for the Safety panel), and a check that the
// code-safety catalog only names checks the image's tools really have: a renamed or removed check must fail here, not silently
// stop finding things.
import Docker from "dockerode";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { engineRequest, STANDARD_IDS, TOPICS, combine, engineFindings, patternFindings } from "../../../code-safety/src/index.ts";
import { config } from "../../src/config.js";
import { DockerSandbox } from "../../src/sandbox.js";
import { buildServer } from "../../src/server.js";

let app: Awaited<ReturnType<typeof buildServer>>;
const docker = new Docker();

async function analyze(files: Record<string, string>, analysis: { tidy: string[]; cppcheck: boolean }, flags = ["-std=c++20"]) {
  const res = await app.inject({ method: "POST", url: "/run", payload: { mode: "analyze", userFiles: files, flags, analysis } });
  return { status: res.statusCode, body: res.json() };
}

/** Run a command in the sandbox image (not the job entrypoint) and capture its output. */
async function inImage(cmd: string[]): Promise<string> {
  const c = await docker.createContainer({ Image: config.sandboxImage, Entrypoint: cmd, Cmd: [], NetworkDisabled: true, Labels: { "zth.sandbox": "1" }, HostConfig: { AutoRemove: false } });
  try {
    await c.start();
    await c.wait();
    const buf = await c.logs({ stdout: true, stderr: false, follow: false });
    // strip docker's 8-byte frame headers
    let out = "";
    for (let i = 0; i + 8 <= buf.length; ) {
      const n = buf.readUInt32BE(i + 4);
      out += buf.subarray(i + 8, i + 8 + n).toString("utf8");
      i += 8 + n;
    }
    return out;
  } finally {
    await c.remove({ force: true }).catch(() => {});
  }
}

beforeAll(async () => {
  app = await buildServer({ sandbox: new DockerSandbox(docker, config), config, logger: false });
});
afterAll(async () => {
  await app.close();
});

describe("catalog against the image's tools", () => {
  it("names only clang-tidy checks and cppcheck ids that exist", async () => {
    const tidyList = await inImage(["clang-tidy", "-checks=*", "-list-checks"]);
    const tidyNames = new Set(tidyList.split(/\s+/).filter((s) => /^[a-z]/.test(s)));
    const cppList = await inImage(["cppcheck", "--errorlist"]);
    const cppIds = new Set([...cppList.matchAll(/<error id="([^"]+)"/g)].map((m) => m[1]!));
    expect(tidyNames.size).toBeGreaterThan(300);
    expect(cppIds.size).toBeGreaterThan(200);
    // cppcheck emits these but leaves them out of --errorlist (checked by the "analyses" test below, which needs uninitvar to appear)
    const unlisted = new Set(["uninitvar"]);
    const missing: string[] = [];
    for (const t of TOPICS)
      for (const d of t.detect)
        if (!(d.tool === "clang-tidy" ? tidyNames : cppIds).has(d.check) && !(d.tool === "cppcheck" && unlisted.has(d.check))) missing.push(`${t.id}: ${d.tool} ${d.check}`);
    expect(missing).toEqual([]);
  }, 60_000);
});

describe("mode analyze", () => {
  it("returns structured findings from both tools, nothing is run", async () => {
    const src = '#include <cstring>\n#include <cstdlib>\nint main() { char b[4]; strcpy(b, "hello world"); int* q = nullptr; *q = 1; int u; return u; }\n';
    const { status, body } = await analyze({ "main.cpp": src }, engineRequest(STANDARD_IDS));
    expect(status).toBe(200);
    expect(body.analysis.tools).toEqual({ "clang-tidy": "ok", cppcheck: "ok" });
    const topics = engineFindings(body.analysis.findings, { "main.cpp": src }, STANDARD_IDS).findings.map((f) => f.topic);
    expect(topics).toEqual(expect.arrayContaining(["buffer-overflow", "null-deref", "unbounded-copy", "uninitialized"]));
    expect(body.stdout).toBe("");
    const merged = combine(patternFindings({ "main.cpp": src }, STANDARD_IDS), engineFindings(body.analysis.findings, { "main.cpp": src }, STANDARD_IDS).findings);
    expect(merged.find((f) => f.topic === "unbounded-copy")?.sources.length).toBeGreaterThanOrEqual(2); // pattern + clang-tidy
  }, 60_000);

  it("analyses several files and reports the right file name", async () => {
    const { body } = await analyze({ "main.cpp": '#include "util.h"\nint main(){ return f(0); }\n', "util.h": "inline int f(int d){ return 10 / d; }\n#include <cstdlib>\ninline int g(){ return atoi(\"1\"); }\n" }, engineRequest(["cwe", "cert"]));
    const files = new Set<string>(body.analysis.findings.map((f: { file: string }) => f.file));
    expect([...files].every((f) => f === "main.cpp" || f === "util.h")).toBe(true);
    expect(body.analysis.findings.some((f: { file: string }) => f.file === "util.h")).toBe(true);
  }, 60_000);

  it("flags code that does not compile as incomplete", async () => {
    const { body } = await analyze({ "main.cpp": "int main( { return 0 }\n" }, engineRequest(["cert"]));
    expect(engineFindings(body.analysis.findings, { "main.cpp": "" }, ["cert"]).incomplete).toBe(true);
  }, 60_000);

  it("is clean for clean code", async () => {
    const { body } = await analyze({ "main.cpp": "#include <vector>\nint main(){ std::vector<int> v{1,2,3}; return static_cast<int>(v.size()) - 3; }\n" }, engineRequest(["cwe", "cert"]));
    expect(engineFindings(body.analysis.findings, {}, ["cwe", "cert"]).findings).toEqual([]);
  }, 60_000);

  it("rejects a request without analysis, an unsafe check name, and analysis in another mode", async () => {
    const bad = async (payload: object) => (await app.inject({ method: "POST", url: "/run", payload })).statusCode;
    expect(await bad({ mode: "analyze", userFiles: { "main.cpp": "int main(){}" } })).toBe(400);
    expect(await bad({ mode: "analyze", userFiles: { "main.cpp": "int main(){}" }, analysis: { tidy: ["x;rm -rf /"], cppcheck: false } })).toBe(400);
    expect(await bad({ mode: "run", userFiles: { "main.cpp": "int main(){}" }, analysis: { tidy: [], cppcheck: true } })).toBe(400);
  });

  it("leaves no containers behind", async () => {
    expect((await docker.listContainers({ all: true, filters: { label: ["zth.sandbox=1"] } })).length).toBe(0);
  });
});
