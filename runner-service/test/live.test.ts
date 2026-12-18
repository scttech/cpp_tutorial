// The live session manager, with a stand-in for the container: who may open a session, what is passed on, and the limits.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { config } from "../src/config.js";
import { LiveManager, liveConfig, type LiveBackend, type LiveHandlers, type LiveJob, type LiveSocket } from "../src/live.js";
import { consoleProblem } from "../src/liveConsole.js";
import { parseCommand, parseStart } from "../src/liveProtocol.js";

class FakeProcess {
  sent: unknown[] = [];
  killed = 0;
  constructor(readonly job: LiveJob, readonly handlers: LiveHandlers) {}
  send(line: string) {
    this.sent.push(JSON.parse(line));
  }
  async kill() {
    this.killed++;
  }
  say(ev: Record<string, unknown>) {
    this.handlers.onEvent(ev);
  }
}

class FakeBackend implements LiveBackend {
  processes: FakeProcess[] = [];
  delay = 0;
  failWith: Error | undefined;
  async start(job: LiveJob, h: LiveHandlers) {
    if (this.delay) await new Promise((r) => setTimeout(r, this.delay));
    if (this.failWith) throw this.failWith;
    const p = new FakeProcess(job, h);
    this.processes.push(p);
    return p;
  }
}

class FakeSocket implements LiveSocket {
  texts: Record<string, unknown>[] = [];
  closed = 0;
  buffered = 0;
  send(text: string) {
    this.texts.push(JSON.parse(text));
  }
  close() {
    this.closed++;
  }
  get events() {
    return this.texts.map((t) => t.e);
  }
}

const START = JSON.stringify({ t: "start", files: { "main.cpp": "int main(){}" }, flags: ["-std=c++20"], breakpoints: [{ id: 1, file: "main.cpp", line: 1 }] });
const settle = () => vi.advanceTimersByTimeAsync(1);

let backend: FakeBackend;
let manager: LiveManager;
const limits = { ...config.live, idleMs: 1000, totalMs: 5000, maxSessions: 2, maxPerClient: 1, enabled: true };

beforeEach(() => {
  vi.useFakeTimers();
  backend = new FakeBackend();
  manager = new LiveManager(backend, liveConfig({ ...config, live: limits }));
});
afterEach(() => {
  vi.useRealTimers();
});

async function ready(client = "a") {
  const socket = new FakeSocket();
  const conn = manager.open(socket, client);
  conn.message(START);
  await settle();
  const proc = backend.processes.at(-1)!;
  proc.say({ e: "compiled", ok: true });
  proc.say({ e: "started" });
  return { socket, conn, proc };
}

describe("console grammar", () => {
  it.each(["print x", "p x", "print/x x", "print v[1] + 2", "print v.size()", "ptype v", "whatis x", "x/4dw &x", "x &x", "bt", "backtrace 3", "up", "down 2", "info locals", "info args", "watch total"])(
    "accepts %s",
    (text) => expect(consoleProblem(text)).toBeUndefined(),
  );
  it.each([
    "shell ls",
    "!ls",
    "python print(1)",
    "source /etc/passwd",
    "run",
    "set var x = 1",
    "call f()",
    "print x = 3",
    "print x++",
    "print $rip",
    'print "abc"',
    "print x; shell id",
    "print `id`",
    "print -pretty -- x",
    "delete",
    "info registers",
    "info shared",
    "file /bin/sh",
    "pipe print x | sh",
    "define f",
    "frame function main",
    "",
    "print x\nshell id",
    "x/999d &x".replace("999", "9999"),
    "print " + "x".repeat(300),
  ])("refuses %j", (text) => expect(consoleProblem(text)).toBeDefined());
});

describe("protocol", () => {
  it("rebuilds nothing it does not name", () => {
    const p = parseCommand(JSON.stringify({ t: "next", extra: "shell id" }));
    expect(p.ok && p.value).toEqual({ t: "next" });
  });
  it("refuses unknown commands, bad breakpoints and unsafe conditions", () => {
    expect(parseCommand('{"t":"run"}').ok).toBe(false);
    expect(parseCommand('{"t":"break","id":1,"file":"../x.cpp","line":3}').ok).toBe(false);
    expect(parseCommand('{"t":"break","id":1,"file":"main.cpp","line":0}').ok).toBe(false);
    expect(parseCommand('{"t":"break","id":1,"file":"main.cpp","line":3,"condition":"x = 1"}').ok).toBe(false);
    expect(parseCommand('{"t":"watches","list":["a","b","c","d","e","f","g","h","i"]}').ok).toBe(false);
    expect(parseCommand("not json").ok).toBe(false);
    expect(parseCommand('{"t":"break","id":1,"file":"main.cpp","line":3,"condition":"i == 2"}').ok).toBe(true);
  });
  it("checks the start message like a run request", () => {
    expect(parseStart(START).ok).toBe(true);
    expect(parseStart(JSON.stringify({ t: "start", files: { "main.cpp": "" }, flags: ["-Dx;rm"] })).ok).toBe(false);
    expect(parseStart(JSON.stringify({ t: "start", files: { "../main.cpp": "" } })).ok).toBe(false);
    expect(parseStart(JSON.stringify({ t: "start", files: { "main.cpp": "" }, watches: ["x = 1"] })).ok).toBe(false);
  });
});

describe("a session", () => {
  it("starts a container from the first message and passes the checked job on", async () => {
    const { proc } = await ready();
    expect(proc.job).toMatchObject({
      mode: "live",
      files: { "main.cpp": "int main(){}" },
      flags: ["-std=c++20"],
      breakpoints: [{ id: 1, file: "main.cpp", line: 1 }],
      limits: { memoryMb: limits.memoryMb },
    });
  });

  it("forwards the debugger's events and drops anything else", async () => {
    const { socket, proc } = await ready();
    proc.say({ e: "stopped", reason: "start", trace: null });
    proc.say({ e: "evil", x: 1 });
    proc.say({ nothing: true });
    expect(socket.events).toEqual(["compiled", "started", "stopped"]);
  });

  it("passes commands on only once the program is ready, rebuilt from the checked fields", async () => {
    const socket = new FakeSocket();
    const conn = manager.open(socket, "a");
    conn.message(START);
    await settle();
    const proc = backend.processes[0]!;
    conn.message('{"t":"next"}');
    expect(proc.sent).toEqual([]);
    expect(socket.events.at(-1)).toBe("error");
    proc.say({ e: "started" });
    conn.message('{"t":"next","junk":"shell id"}');
    conn.message('{"t":"console","id":4,"text":"print  x"}');
    conn.message('{"t":"stdin","d":"3\\n"}');
    expect(proc.sent).toEqual([{ t: "next" }, { t: "console", id: 4, text: "print  x" }, { t: "stdin", d: "3\n" }]);
  });

  it("refuses a command that is not allowed and tells the browser", async () => {
    const { socket, conn, proc } = await ready();
    conn.message('{"t":"console","id":1,"text":"shell id"}');
    conn.message('{"t":"nope"}');
    expect(proc.sent).toEqual([]);
    expect(socket.texts.filter((t) => t.e === "error")).toHaveLength(2);
  });

  it("stop removes the container and closes", async () => {
    const { socket, conn, proc } = await ready();
    conn.message('{"t":"stop"}');
    await settle();
    expect(proc.killed).toBe(1);
    expect(socket.closed).toBe(1);
    expect(socket.texts.at(-1)).toEqual({ e: "closed", reason: "stopped" });
    expect(manager.stats.sessions).toBe(0);
  });

  it("the browser going away removes the container", async () => {
    const { conn, proc } = await ready();
    conn.closed();
    await settle();
    expect(proc.killed).toBe(1);
    expect(manager.stats.sessions).toBe(0);
  });

  it("ends when the container ends or the program is gone, and when nothing can be debugged", async () => {
    const a = await ready("a");
    a.proc.say({ e: "ended" });
    await settle();
    expect(a.proc.killed).toBe(1);
    expect(a.socket.texts.at(-1)).toEqual({ e: "closed", reason: "ended" });

    const socket = new FakeSocket();
    manager.open(socket, "b").message(START);
    await settle();
    const proc = backend.processes.at(-1)!;
    proc.say({ e: "compiled", ok: false, output: "error: ..." });
    await settle();
    expect(proc.killed).toBe(1);
    expect(socket.events).toEqual(["compiled", "closed"]);

    const c = await ready("c");
    c.proc.handlers.onEnd();
    await settle();
    expect(c.proc.killed).toBe(1);
    expect(manager.stats.sessions).toBe(0);
  });

  it("a fatal error from the debugger ends the session", async () => {
    const { proc, socket } = await ready();
    proc.say({ e: "error", message: "gdb died", fatal: true });
    await settle();
    expect(proc.killed).toBe(1);
    expect(socket.texts.at(-1)).toEqual({ e: "closed", reason: "error" });
  });

  it("a failed container start is reported and leaves nothing reserved", async () => {
    backend.failWith = new Error("docker said no");
    const socket = new FakeSocket();
    manager.open(socket, "a").message(START);
    await settle();
    expect(socket.texts.some((t) => t.e === "error" && t.fatal === true)).toBe(true);
    expect(JSON.stringify(socket.texts)).not.toContain("docker said no");
    expect(manager.stats.sessions).toBe(0);
    backend.failWith = undefined;
    await ready("a"); // the same client can try again
  });

  it("a session ended while its container is still starting does not leave the container behind", async () => {
    backend.delay = 500;
    const socket = new FakeSocket();
    const conn = manager.open(socket, "a");
    conn.message(START);
    await settle();
    conn.closed();
    await vi.advanceTimersByTimeAsync(600);
    expect(backend.processes).toHaveLength(1);
    expect(backend.processes[0]!.killed).toBe(1);
    expect(manager.stats.sessions).toBe(0);
  });
});

describe("limits", () => {
  it("ends a session with no command for the idle time, and a command starts the time again", async () => {
    const { socket, conn, proc } = await ready();
    await vi.advanceTimersByTimeAsync(800);
    conn.message('{"t":"next"}');
    await vi.advanceTimersByTimeAsync(800);
    expect(proc.killed).toBe(0);
    await vi.advanceTimersByTimeAsync(300);
    expect(proc.killed).toBe(1);
    expect(socket.texts.at(-1)).toEqual({ e: "closed", reason: "idle" });
  });

  it("a ping does not count as activity", async () => {
    const { conn, proc } = await ready();
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(400);
      conn.message('{"t":"ping"}');
    }
    expect(proc.killed).toBe(1);
  });

  it("ends a session at the total time however busy it is", async () => {
    const { socket, conn, proc } = await ready();
    for (let i = 0; i < 12; i++) {
      await vi.advanceTimersByTimeAsync(500);
      conn.message('{"t":"next"}');
    }
    expect(proc.killed).toBe(1);
    expect(socket.texts.at(-1)).toEqual({ e: "closed", reason: "time" });
  });

  it("closes a connection that never says what to debug", async () => {
    const socket = new FakeSocket();
    manager.open(socket, "a");
    await vi.advanceTimersByTimeAsync(11_000);
    expect(socket.closed).toBe(1);
    expect(backend.processes).toHaveLength(0);
  });

  it("allows one session per client and a few in all", async () => {
    await ready("a");
    const second = new FakeSocket();
    manager.open(second, "a").message(START);
    await settle();
    expect(second.texts[0]).toMatchObject({ e: "error", fatal: true });
    expect(backend.processes).toHaveLength(1);

    await ready("b");
    const third = new FakeSocket();
    manager.open(third, "c").message(START);
    await settle();
    expect(String(third.texts[0]?.message)).toContain("busy");
    expect(backend.processes).toHaveLength(2);
  });

  it("frees the place when a session ends", async () => {
    const a = await ready("a");
    a.conn.message('{"t":"stop"}');
    await settle();
    await ready("a");
    expect(backend.processes).toHaveLength(2);
  });

  it("refuses everything when live debugging is turned off", async () => {
    manager = new LiveManager(backend, liveConfig({ ...config, live: { ...limits, enabled: false } }));
    const socket = new FakeSocket();
    manager.open(socket, "a").message(START);
    await settle();
    expect(String(socket.texts[0]?.message)).toContain("turned off");
    expect(backend.processes).toHaveLength(0);
  });

  it("ends a flood of messages", async () => {
    const { socket, conn, proc } = await ready();
    for (let i = 0; i < 400; i++) conn.message('{"t":"ping"}');
    await settle();
    expect(proc.killed).toBe(1);
    expect(socket.texts.at(-1)).toEqual({ e: "closed", reason: "flood" });
  });

  it("ends a session whose browser reads too slowly", async () => {
    const { socket, proc } = await ready();
    socket.buffered = 9 * 1024 * 1024;
    proc.say({ e: "output", s: "out", d: "x" });
    await settle();
    expect(proc.killed).toBe(1);
    expect(socket.texts.at(-1)).toEqual({ e: "closed", reason: "slow" });
  });

  it("refuses an oversized message without starting anything", async () => {
    const socket = new FakeSocket();
    manager.open(socket, "a").message("x".repeat(200_000));
    await settle();
    expect(socket.texts[0]).toMatchObject({ e: "error" });
    expect(backend.processes).toHaveLength(0);
  });

  it("closeAll ends every session and waits for the containers", async () => {
    const a = await ready("a");
    const b = await ready("b");
    await manager.closeAll();
    expect(a.proc.killed + b.proc.killed).toBe(2);
    expect(manager.stats.sessions).toBe(0);
  });
});
