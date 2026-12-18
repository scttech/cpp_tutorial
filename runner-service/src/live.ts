// Live debugging: one sandbox container per session keeps the learner's program running under gdb, and the browser steps it
// over a WebSocket. This file is the session manager: who may open a session, what the browser may send, how long a session
// may last, and that its container is gone when it ends. How the container is made and spoken to is the LiveBackend
// (liveDocker.ts), so everything here is tested without Docker, and the Docker side is tested on its own.
import type { Config } from "./config.js";
import { EVENT_TYPES, MAX_MESSAGE_BYTES, parseCommand, parseStart, type LiveCommand, type LiveStart } from "./liveProtocol.js";

/** What a container is asked to do: compile the files, then run the program under gdb until told to stop. */
export interface LiveJob {
  mode: "live";
  files: Record<string, string>;
  testFiles: Record<string, never>;
  flags: string[];
  libs: string[];
  analyzers: never[];
  stdin: "";
  limits: { wallMs: number; memoryMb: number; maxOutputBytes: number; compileMs: number };
  watches: string[];
  memory: boolean;
  breakpoints: LiveStart["breakpoints"];
  input: string;
  /** The container ends itself after this long even if the service is gone. */
  totalS: number;
}

export interface LiveProcess {
  /** One command (a JSON text, no newline). */
  send(line: string): void;
  /** Ends the session's container and removes it. Safe to call again. Resolves when it is gone. */
  kill(): Promise<void>;
}

export interface LiveHandlers {
  /** An event from the program's debugger (a parsed "@@LIVE" line). */
  onEvent(ev: Record<string, unknown>): void;
  /** The container ended by itself (the program and gdb finished, or it died). */
  onEnd(): void;
}

export interface LiveBackend {
  start(job: LiveJob, handlers: LiveHandlers): Promise<LiveProcess>;
}

/** The browser's end of a session. */
export interface LiveSocket {
  send(text: string): void;
  close(): void;
  /** Bytes queued to the browser that it has not read yet. */
  readonly buffered: number;
}

export type CloseReason = "stopped" | "idle" | "time" | "ended" | "client" | "error" | "flood" | "slow" | "shutdown";

const START_WITHIN_MS = 10_000;
const FLOOD_MESSAGES = 300; // in one FLOOD_WINDOW_MS
const FLOOD_WINDOW_MS = 10_000;
const MAX_BUFFERED = 8 * 1024 * 1024;

type LiveConfig = Config["live"] & { compileMs: number };

export function liveConfig(cfg: Config): LiveConfig {
  return { ...cfg.live, compileMs: cfg.compileMs };
}

export class LiveManager {
  private readonly all = new Set<Session>();
  private readonly perClient = new Map<string, number>();

  constructor(
    private readonly backend: LiveBackend,
    private readonly cfg: LiveConfig,
    private readonly log: (msg: string, extra?: object) => void = () => {},
  ) {}

  get stats() {
    return { sessions: this.all.size, max: this.cfg.maxSessions };
  }

  /** The browser connected. The returned object takes its messages and its disconnection. */
  open(socket: LiveSocket, clientKey: string): { message(raw: string): void; closed(): void } {
    const session = new Session(this, socket, clientKey);
    return { message: (raw) => session.message(raw), closed: () => void session.end("client", false) };
  }

  /** Ends every session (the service is stopping) and waits until their containers are gone. */
  async closeAll(): Promise<void> {
    await Promise.all([...this.all].map((s) => s.end("shutdown")));
  }

  // -- used by Session
  /** Reserves a place for a session, or says why not. */
  reserve(clientKey: string, session: Session): string | undefined {
    if (!this.cfg.enabled) return "Live debugging is turned off on this runner.";
    if ((this.perClient.get(clientKey) ?? 0) >= this.cfg.maxPerClient)
      return "You already have a live session open. Stop it first (or close its other tab).";
    if (this.all.size >= this.cfg.maxSessions) return "The live debugger is busy. Try again in a minute.";
    this.all.add(session);
    this.perClient.set(clientKey, (this.perClient.get(clientKey) ?? 0) + 1);
    return undefined;
  }

  release(clientKey: string, session: Session) {
    if (!this.all.delete(session)) return;
    const n = (this.perClient.get(clientKey) ?? 1) - 1;
    if (n <= 0) this.perClient.delete(clientKey);
    else this.perClient.set(clientKey, n);
  }

  get config() {
    return this.cfg;
  }
  get backendRef() {
    return this.backend;
  }
  note(msg: string, extra?: object) {
    this.log(msg, extra);
  }
}

class Session {
  private state: "new" | "starting" | "ready" | "ending" = "new";
  private proc: LiveProcess | undefined;
  private reserved = false;
  private ending: Promise<void> | undefined;
  private idleTimer: NodeJS.Timeout | undefined;
  private totalTimer: NodeJS.Timeout | undefined;
  private startTimer: NodeJS.Timeout | undefined;
  private recent: number[] = [];

  constructor(
    private readonly manager: LiveManager,
    private readonly socket: LiveSocket,
    private readonly clientKey: string,
  ) {
    this.startTimer = setTimeout(() => void this.end("idle"), START_WITHIN_MS);
  }

  message(raw: string) {
    if (this.state === "ending") return;
    if (raw.length > MAX_MESSAGE_BYTES) return void this.refuse("That message is too large.");
    const now = Date.now();
    this.recent = this.recent.filter((t) => now - t < FLOOD_WINDOW_MS);
    this.recent.push(now);
    if (this.recent.length > FLOOD_MESSAGES) return void this.end("flood");

    if (this.state === "new") return void this.begin(raw);
    const parsed = parseCommand(raw);
    if (!parsed.ok) return this.tell({ e: "error", message: "That command was refused: " + parsed.error, paused: this.state === "ready" });
    const cmd = parsed.value;
    if (cmd.t === "ping") return;
    this.touch();
    if (cmd.t === "stop") return void this.end("stopped");
    if (this.state !== "ready") return this.tell({ e: "error", message: "The debugger is still starting.", paused: false });
    this.proc?.send(JSON.stringify(rebuild(cmd)));
  }

  /** The first message: check it, take a place, and start the container. */
  private async begin(raw: string) {
    const parsed = parseStart(raw);
    if (!parsed.ok) return void this.refuse("That request was refused: " + parsed.error, true);
    const start = parsed.value;
    if (!Object.keys(start.files).some((n) => /\.(cpp|cc|cxx)$/.test(n))) return void this.refuse("There is no .cpp file to debug.", true);
    const why = this.manager.reserve(this.clientKey, this);
    if (why !== undefined) return void this.refuse(why, true);
    this.reserved = true;
    this.state = "starting";
    clearTimeout(this.startTimer);
    const cfg = this.manager.config;
    this.touch();
    this.totalTimer = setTimeout(() => void this.end("time"), cfg.totalMs);
    const job: LiveJob = {
      mode: "live",
      files: start.files,
      testFiles: {},
      flags: start.flags.length ? start.flags : ["-std=c++20", "-Wall", "-Wextra"],
      libs: start.libs,
      analyzers: [],
      stdin: "",
      limits: { wallMs: cfg.totalMs, memoryMb: cfg.memoryMb, maxOutputBytes: cfg.maxOutputBytes, compileMs: cfg.compileMs },
      watches: start.watches,
      memory: start.memory === true,
      breakpoints: start.breakpoints,
      input: start.input ?? "",
      totalS: Math.ceil(cfg.totalMs / 1000) + 30,
    };
    try {
      const proc = await this.manager.backendRef.start(job, {
        onEvent: (ev) => this.event(ev),
        onEnd: () => void this.end("ended"),
      });
      if (this.isEnding()) {
        await proc.kill(); // the session was ended while the container was starting
        return;
      }
      this.proc = proc;
    } catch (e) {
      this.manager.note("live session could not start", { error: String(e) });
      this.tell({ e: "error", message: "The live debugger could not start.", fatal: true });
      await this.end("error");
    }
  }

  private isEnding() {
    return this.state === "ending";
  }

  private event(ev: Record<string, unknown>) {
    if (this.state === "ending") return;
    const kind = ev.e;
    if (typeof kind !== "string" || !EVENT_TYPES.has(kind)) return;
    if (kind === "started") this.state = "ready";
    if (this.socket.buffered > MAX_BUFFERED) return void this.end("slow");
    this.tell(ev);
    if (kind === "compiled" && ev.ok === false) void this.end("ended"); // nothing to debug: the compiler's errors were just sent
    else if (kind === "ended") void this.end("ended");
    else if (kind === "error" && ev.fatal === true) void this.end("error");
  }

  private tell(ev: object) {
    try {
      this.socket.send(JSON.stringify(ev));
    } catch {
      // the browser has gone; its close is handled by closed()
    }
  }

  private refuse(message: string, andClose = false) {
    this.tell({ e: "error", message, paused: this.state === "ready", ...(andClose ? { fatal: true } : {}) });
    if (andClose) void this.end("error");
  }

  /** Any command from the browser starts the idle time again. */
  private touch() {
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => void this.end("idle"), this.manager.config.idleMs);
  }

  /** Ends the session: removes the container, then tells the browser why and closes. So "closed" means the container is gone and
   * the place is free (a learner who stops and starts again at once is not refused). Safe to call again. */
  end(reason: CloseReason, notify = true): Promise<void> {
    this.ending ??= (async () => {
      this.state = "ending";
      clearTimeout(this.idleTimer);
      clearTimeout(this.totalTimer);
      clearTimeout(this.startTimer);
      try {
        await this.proc?.kill();
      } finally {
        if (this.reserved) this.manager.release(this.clientKey, this);
        if (notify) this.tell({ e: "closed", reason });
        try {
          this.socket.close();
        } catch {
          // already closed
        }
      }
    })();
    return this.ending;
  }
}

/** A command as it goes to the container: only the fields the schema names. */
function rebuild(cmd: LiveCommand): Record<string, unknown> {
  switch (cmd.t) {
    case "break":
      return { t: "break", id: cmd.id, file: cmd.file, line: cmd.line, ...(cmd.condition !== undefined ? { condition: cmd.condition } : {}) };
    case "unbreak":
      return { t: "unbreak", id: cmd.id };
    case "watches":
      return { t: "watches", list: cmd.list };
    case "console":
      return { t: "console", id: cmd.id, text: cmd.text };
    case "stdin":
      return { t: "stdin", d: cmd.d };
    default:
      return { t: cmd.t };
  }
}
