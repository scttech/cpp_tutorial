function int(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a non-negative integer`);
  return n;
}

export const config = {
  port: int("PORT", 8080),
  host: process.env.HOST ?? "0.0.0.0",
  sandboxImage: process.env.SANDBOX_IMAGE ?? "zth-sandbox",
  /** e.g. "runsc" to run sandboxes under gVisor. Empty = Docker default (runc). */
  sandboxRuntime: process.env.SANDBOX_RUNTIME ?? "",
  maxConcurrent: int("MAX_CONCURRENT", 4),
  maxQueued: int("MAX_QUEUED", 16),
  rateLimitPerMinute: int("RATE_LIMIT_PER_MINUTE", 60),
  /** The site's address(es), comma-separated. localhost and 127.0.0.1 are the same site to the user but different origins to a browser. */
  corsOrigin: (process.env.CORS_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173").split(",").map((o) => o.trim()).filter(Boolean),
  compileMs: int("COMPILE_MS", 30_000),
  /** Live debugging (live.ts): a program kept running under gdb for the learner to step through. */
  live: {
    enabled: process.env.LIVE_ENABLED !== "0",
    /** Sessions at once, in all, and from one address. */
    maxSessions: int("LIVE_MAX_SESSIONS", 3),
    maxPerClient: int("LIVE_MAX_PER_CLIENT", 1),
    /** A session with no command from the browser for this long is ended, and none lasts longer than the total. */
    idleMs: int("LIVE_IDLE_MS", 120_000),
    totalMs: int("LIVE_TOTAL_MS", 600_000),
    memoryMb: int("LIVE_MEMORY_MB", 256),
    maxOutputBytes: int("LIVE_MAX_OUTPUT_BYTES", 262_144),
  },
  /** Hard ceilings; requests asking for more are clamped. */
  ceilings: {
    wallMs: int("MAX_WALL_MS", 10_000),
    memoryMb: int("MAX_MEMORY_MB", 512),
    maxOutputBytes: int("MAX_OUTPUT_BYTES", 262_144),
  },
};

export type Config = typeof config;
