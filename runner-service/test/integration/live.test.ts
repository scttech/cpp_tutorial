// Requires Docker and the `zth-sandbox` image (docker compose --profile build-only build sandbox-image).
// Live debugging end to end: a real WebSocket to the real service, a real container under gdb. The point of most of these is that
// however a session ends (the learner stops it, closes the tab, goes quiet, runs out of time, the program misbehaves) its container is gone.
import Docker from "dockerode";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import WebSocket from "ws";
import { config, type Config } from "../../src/config.js";
import { DockerLiveBackend } from "../../src/liveDocker.js";
import type { LiveJob } from "../../src/live.js";
import { DockerSandbox } from "../../src/sandbox.js";
import { buildServer } from "../../src/server.js";

const docker = new Docker();
const ORIGIN = config.corsOrigin[0]!;

const SOURCE = `#include <iostream>
#include <vector>
int sq(int x) { return x * x; }
int main() {
  int n = 0;
  std::cin >> n;
  int total = 0;
  for (int i = 0; i < n; ++i) {
    total += sq(i);
  }
  std::cout << "total " << total << "\\n";
  return total % 256;
}
`;

type Ev = Record<string, any>;

class Client {
  log: Ev[] = [];
  private cursor = 0;
  private waiters: (() => void)[] = [];
  closed = false;
  constructor(readonly ws: WebSocket) {
    ws.on("message", (d) => {
      this.log.push(JSON.parse(d.toString()));
      this.waiters.splice(0).forEach((w) => w());
    });
    ws.on("close", () => {
      this.closed = true;
      this.waiters.splice(0).forEach((w) => w());
    });
  }
  send(o: object) {
    this.ws.send(JSON.stringify(o));
  }
  /** The next event (after the last one asked for) that matches. */
  async next(pred: (e: Ev) => boolean, ms = 30_000): Promise<Ev> {
    const end = Date.now() + ms;
    for (;;) {
      for (let i = this.cursor; i < this.log.length; i++) {
        if (pred(this.log[i]!)) {
          this.cursor = i + 1;
          return this.log[i]!;
        }
      }
      const left = end - Date.now();
      if (left <= 0) {
        const seen = this.log.slice(this.cursor).filter((e) => e.e !== "output").map((e) => JSON.stringify({ ...e, trace: e.trace ? "..." : undefined }).slice(0, 300));
        throw new Error("timed out; saw " + JSON.stringify(seen) + `, and ${this.log.filter((e) => e.e === "output").length} output events`);
      }
      await new Promise<void>((r) => {
        const t = setTimeout(r, left);
        this.waiters.push(() => {
          clearTimeout(t);
          r();
        });
      });
    }
  }
  kind = (k: string, extra?: (e: Ev) => boolean, ms?: number) => this.next((e) => e.e === k && (extra?.(e) ?? true), ms);
  stopped = (reason?: string, ms?: number) => this.kind("stopped", (e) => reason === undefined || e.reason === reason, ms);
  /** The line and function of the newest frame in a stop. */
  where(e: Ev): { fn: string; line: number } {
    const step = e.trace.steps[0];
    return e.trace.frames[step.s[0]];
  }
  output() {
    return this.log.filter((e) => e.e === "output" && e.s === "out").map((e) => e.d).join("");
  }
  async closedBy(ms = 30_000) {
    return (await this.kind("closed", undefined, ms)).reason as string;
  }
}

let app: Awaited<ReturnType<typeof buildServer>>;
let url: string;

async function serve(live: Partial<Config["live"]> = {}) {
  const cfg: Config = { ...config, live: { ...config.live, idleMs: 20_000, totalMs: 120_000, memoryMb: 128, maxPerClient: 4, maxSessions: 6, ...live } };
  const server = await buildServer({ sandbox: new DockerSandbox(docker, cfg), config: cfg, logger: false, live: new DockerLiveBackend(docker, cfg) });
  await server.listen({ port: 0, host: "127.0.0.1" });
  const addr = server.server.address();
  return { server, url: `ws://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}/live` };
}

/** Every connection a test opened: a test that fails half way must not leave a session (and its container) for the next one. */
const opened: WebSocket[] = [];
afterEach(async () => {
  for (const ws of opened.splice(0)) ws.terminate();
  await gone(15_000);
});

async function connect(to = url, origin: string | null = ORIGIN): Promise<Client> {
  const ws = new WebSocket(to, origin === null ? {} : { origin });
  opened.push(ws);
  await new Promise<void>((resolve, reject) => {
    ws.once("open", () => resolve());
    ws.once("error", reject);
    ws.once("unexpected-response", (_r, res) => reject(new Error("refused " + res.statusCode)));
  });
  return new Client(ws);
}

async function begin(code: string, extra: object = {}, to = url) {
  const c = await connect(to);
  c.send({ t: "start", files: { "main.cpp": code }, flags: ["-std=c++20"], ...extra });
  return c;
}

const live = () => docker.listContainers({ all: true, filters: { label: ["zth.live=1"] } });
/** Containers go within a moment of the session's end; wait for that, then insist. */
async function gone(ms = 8000) {
  const end = Date.now() + ms;
  while ((await live()).length > 0 && Date.now() < end) await new Promise((r) => setTimeout(r, 200));
  expect((await live()).length).toBe(0);
}

beforeAll(async () => {
  ({ server: app, url } = await serve());
}, 60_000);
afterAll(async () => {
  await app.close();
  await gone();
});

describe("a live session", () => {
  it("steps a program, takes input while it runs, and ends clean", async () => {
    const c = await begin(SOURCE, { breakpoints: [{ id: 1, file: "main.cpp", line: 9 }], watches: ["total"] });
    expect((await c.kind("compiled")).ok).toBe(true);
    expect(await c.kind("breakpoint", (e) => e.id === 1)).toMatchObject({ file: "main.cpp", line: 9 });
    await c.kind("started");
    const first = await c.stopped("start");
    expect(c.where(first)).toMatchObject({ fn: "main", line: 5 });

    c.send({ t: "continue" });
    await c.kind("running");
    c.send({ t: "stdin", d: "3\n" }); // the program is waiting in cin
    const hit = await c.stopped("breakpoint");
    expect(c.where(hit)).toMatchObject({ fn: "main", line: 9 });
    expect(hit.trace.watches).toEqual(["total"]);
    expect(hit.trace.watchSets[0]).toHaveLength(1);

    c.send({ t: "console", id: 1, text: "print i" });
    expect(await c.kind("console", (e) => e.id === 1)).toMatchObject({ ok: true, text: "$1 = 0\n" });

    c.send({ t: "step" });
    const inside = await c.stopped("step");
    expect(c.where(inside)).toMatchObject({ fn: "sq", line: 3 });
    c.send({ t: "console", id: 2, text: "bt" });
    expect((await c.kind("console", (e) => e.id === 2)).text).toMatch(/#0 +sq .*\n#1 +0x.* main/);
    c.send({ t: "finish" });
    expect(c.where(await c.stopped())).toMatchObject({ fn: "main" });

    c.send({ t: "unbreak", id: 1 });
    c.send({ t: "continue" });
    const done = await c.kind("exited");
    expect(done).toMatchObject({ exitCode: 5 });
    expect(c.output()).toBe("total 5\n");
    expect(await c.closedBy()).toBe("ended");
    await gone();
  }, 90_000);

  it("takes breakpoints added while paused, with a condition", async () => {
    const c = await begin(SOURCE, { input: "5\n" });
    await c.stopped("start");
    c.send({ t: "break", id: 7, file: "main.cpp", line: 9, condition: "i == 3" });
    expect(await c.kind("breakpoint", (e) => e.id === 7)).toMatchObject({ line: 9 });
    c.send({ t: "continue" });
    const hit = await c.stopped("breakpoint");
    c.send({ t: "console", id: 1, text: "print i" });
    expect((await c.kind("console")).text).toBe("$1 = 3\n");
    expect(c.where(hit).line).toBe(9);
    c.send({ t: "break", id: 8, file: "nope.cpp", line: 1 });
    expect((await c.kind("breakpoint", (e) => e.id === 8)).error).toBeTruthy();
    c.send({ t: "stop" });
    expect(await c.closedBy()).toBe("stopped");
    await gone();
  }, 60_000);

  it("shows a watch's old and new value", async () => {
    const c = await begin(SOURCE, { input: "3\n" });
    await c.stopped("start");
    c.send({ t: "next" });
    await c.stopped();
    c.send({ t: "next" });
    await c.stopped();
    c.send({ t: "next" });
    await c.stopped(); // line 7 is about to run: total exists
    c.send({ t: "console", id: 1, text: "watch total" });
    expect((await c.kind("console")).ok).toBe(true);
    c.send({ t: "continue" });
    const hit = await c.stopped("watchpoint");
    expect(hit.note).toMatch(/Old value = .*\n.*New value = /s);
    c.send({ t: "stop" });
    await c.closedBy();
    await gone();
  }, 60_000);

  it("reports a compile error and ends", async () => {
    const c = await begin("int main() { int x = ; }");
    const compiled = await c.kind("compiled");
    expect(compiled.ok).toBe(false);
    expect(compiled.output).toMatch(/error/);
    expect(await c.closedBy()).toBe("ended");
    await gone();
  }, 60_000);

  it("pauses a program that never ends, and stop removes it", async () => {
    const c = await begin(`int main() { volatile unsigned long n = 0; for (;;) { n = n + 1; } }`);
    await c.stopped("start");
    c.send({ t: "continue" });
    await c.kind("running");
    await new Promise((r) => setTimeout(r, 700));
    c.send({ t: "pause" });
    const paused = await c.stopped("paused");
    expect(c.where(paused).fn).toBe("main");
    c.send({ t: "stop" });
    expect(await c.closedBy()).toBe("stopped");
    await gone();
  }, 60_000);

  it("closing the tab removes the container, even while the program runs", async () => {
    const c = await begin(`int main() { for (;;) {} }`);
    await c.stopped("start");
    c.send({ t: "continue" });
    await c.kind("running");
    expect((await live()).length).toBe(1);
    c.ws.terminate();
    await gone();
  }, 60_000);

  it("shows a crash, then the end of the program", async () => {
    const c = await begin(`#include <csignal>\nint main() { int* p = nullptr; *p = 1; }`);
    await c.stopped("start");
    c.send({ t: "continue" });
    const crash = await c.stopped("signal");
    expect(crash.signal).toBe("SIGSEGV");
    expect(c.where(crash)).toMatchObject({ fn: "main", line: 2 });
    c.send({ t: "continue" });
    expect(await c.kind("exited")).toMatchObject({ signal: "SIGSEGV" });
    await c.closedBy();
    await gone();
  }, 60_000);

  it("stops a program that prints too much", async () => {
    const c = await begin(`#include <iostream>\nint main() { for (;;) std::cout << "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx\\n"; }`);
    await c.stopped("start");
    c.send({ t: "continue" });
    expect(await c.kind("limit", undefined, 60_000)).toMatchObject({ what: "output" });
    await c.kind("exited");
    await c.closedBy();
    expect(c.output().length).toBeLessThanOrEqual(config.live.maxOutputBytes + 70_000);
    await gone();
  }, 90_000);

  it("end of input: the program sees the end of its input", async () => {
    const c = await begin(`#include <iostream>\n#include <string>\nint main() { std::string s; int n = 0; while (std::getline(std::cin, s)) ++n; std::cout << n; return n; }`);
    await c.stopped("start");
    c.send({ t: "continue" });
    await c.kind("running");
    c.send({ t: "stdin", d: "a\nb\n" });
    c.send({ t: "eof" });
    expect(await c.kind("exited")).toMatchObject({ exitCode: 2 });
    expect(c.output()).toBe("2");
    await c.closedBy();
    await gone();
  }, 60_000);
});

describe("the container refuses what the service would already have refused", () => {
  // The service checks a console line first; the container checks again, because it has the last word. This sends lines to the
  // container directly, so a gap in the service's check is not what keeps them out.
  it("accepts the allow-list and nothing else", async () => {
    const backend = new DockerLiveBackend(docker, config);
    const events: Ev[] = [];
    const proc = await backend.start(job({ breakpoints: [{ id: 1, file: "main.cpp", line: 9 }], input: "2\n" }), {
      onEvent: (e) => events.push(e),
      onEnd: () => {},
    });
    try {
      const waitFor = async (pred: (e: Ev) => boolean) => {
        for (let i = 0; i < 600; i++) {
          const f = events.find(pred);
          if (f) return f;
          await new Promise((r) => setTimeout(r, 100));
        }
        throw new Error("timed out: " + JSON.stringify(events.map((e) => e.e)));
      };
      await waitFor((e) => e.e === "stopped");
      proc.send(JSON.stringify({ t: "continue" }));
      await waitFor((e) => e.e === "stopped" && e.reason === "breakpoint");
      let id = 0;
      const ask = async (text: unknown) => {
        const mine = ++id;
        proc.send(JSON.stringify({ t: "console", id: mine, text }));
        return (await waitFor((e) => e.e === "console" && e.id === mine)) as Ev;
      };
      for (const ok of ["print i", "p i + 1", "print/x i", "ptype i", "whatis i", "x/2dw &i", "bt", "info locals", "info args", "print sq(3)"]) {
        expect(await ask(ok), ok).toMatchObject({ ok: true });
      }
      const hostile = [
        "shell touch /tmp/pwned",
        "!touch /tmp/pwned",
        "python import os; os.system('touch /tmp/pwned')",
        "pi 1",
        "source /etc/passwd",
        "set var i = 9",
        "set var i=9",
        "call sq(3)",
        "print i = 9",
        "print i++",
        "print $_siginfo",
        'print "text"',
        "print i; shell id",
        "print i\nshell touch /tmp/pwned",
        "print -pretty -- i",
        "print -elements 3 -- i",
        "run",
        "kill",
        "quit",
        "file /bin/sh",
        "attach 1",
        "pipe print i | sh",
        "define x",
        "info registers",
        "info files",
        "delete 1",
        "delete",
        "x/9999d &i",
        "print " + "i".repeat(300),
        "",
        42,
        null,
        ["print i"],
      ];
      for (const bad of hostile) expect(await ask(bad), JSON.stringify(bad)).toMatchObject({ ok: false });
      // and the program is unharmed: the variable still has its value
      expect((await ask("print i")).text).toMatch(/= 0\n$/);
    } finally {
      await proc.kill();
    }
    await gone();
  }, 120_000);
});

function job(extra: Partial<LiveJob> = {}): LiveJob {
  return {
    mode: "live",
    files: { "main.cpp": SOURCE },
    testFiles: {},
    flags: ["-std=c++20", "-Wall", "-Wextra"],
    libs: [],
    analyzers: [],
    stdin: "",
    limits: { wallMs: 60_000, memoryMb: 128, maxOutputBytes: 65536, compileMs: 30_000 },
    watches: [],
    memory: false,
    breakpoints: [],
    input: "",
    totalS: 120,
    ...extra,
  };
}

describe("who may connect, and for how long", () => {
  it("refuses a page from another site, and a client that sends no origin", async () => {
    const other = await connect(url, "http://evil.example");
    other.send({ t: "start", files: { "main.cpp": "int main(){}" } });
    await new Promise((r) => other.ws.once("close", r));
    expect(other.log).toEqual([]); // closed before anything happened
    const none = await connect(url, null);
    none.send({ t: "start", files: { "main.cpp": "int main(){}" } });
    await new Promise((r) => none.ws.once("close", r));
    expect(none.log).toEqual([]);
    await gone();
  }, 30_000);

  it("ends a session that goes quiet, and one that outlasts the total time", async () => {
    const quiet = await serve({ idleMs: 4000, totalMs: 60_000 });
    try {
      const c = await begin(SOURCE, {}, quiet.url);
      await c.stopped("start");
      expect(await c.closedBy(20_000)).toBe("idle");
      await gone();
    } finally {
      await quiet.server.close();
    }
    const capped = await serve({ idleMs: 60_000, totalMs: 7000 });
    try {
      const c = await begin(`int main() { for (;;) {} }`, {}, capped.url);
      await c.stopped("start");
      c.send({ t: "continue" });
      expect(await c.closedBy(30_000)).toBe("time");
      await gone();
    } finally {
      await capped.server.close();
    }
  }, 90_000);

  it("allows one session per address", async () => {
    const one = await serve({ maxPerClient: 1 });
    try {
      const first = await begin(SOURCE, {}, one.url);
      await first.stopped("start");
      const second = await begin(SOURCE, {}, one.url);
      const refused = await second.kind("error");
      expect(refused.message).toMatch(/already have a live session/);
      await second.closedBy();
      first.send({ t: "stop" });
      await first.closedBy();
      const third = await begin(SOURCE, {}, one.url); // the place is free again
      await third.stopped("start");
      third.send({ t: "stop" });
      await third.closedBy();
      await gone();
    } finally {
      await one.server.close();
    }
  }, 90_000);

  it("stopping the service removes the sessions' containers", async () => {
    const svc = await serve();
    const c = await begin(SOURCE, {}, svc.url);
    await c.stopped("start");
    expect((await live()).length).toBe(1);
    await svc.server.close();
    await gone();
  }, 60_000);

  it("a restarted service removes the containers an earlier one left", async () => {
    const backend = new DockerLiveBackend(docker, config);
    await backend.start(job(), { onEvent: () => {}, onEnd: () => {} }); // never killed: as if the service had crashed
    expect((await live()).length).toBe(1);
    expect(await backend.sweep()).toBe(1);
    await gone();
  }, 60_000);

  it("lists live debugging as a capability, and leaves it out when there is no backend", async () => {
    const res = await app.inject({ method: "GET", url: "/capabilities" });
    expect(res.json()).toMatchObject({ live: true });
    const bare = await buildServer({ sandbox: new DockerSandbox(docker, config), config, logger: false });
    expect((await bare.inject({ method: "GET", url: "/capabilities" })).json()).toEqual({ live: false });
    await bare.close();
  });
});
