import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import websocket from "@fastify/websocket";
import Fastify from "fastify";
import type { Config } from "./config.js";
import { parseDiagnostics } from "./diagnostics.js";
import { LiveManager, liveConfig, type LiveBackend } from "./live.js";
import { MAX_MESSAGE_BYTES } from "./liveProtocol.js";
import { parseRuntimeReport } from "./runtimeReport.js";
import { parseTrace } from "./trace.js";
import { parseAnalysis } from "./analysis.js";
import { JobQueue, QueueFullError } from "./queue.js";
import type { RunResult, Sandbox } from "./types.js";
import { normalize, runBodySchema } from "./validate.js";
import { extractTestResults } from "./zth.js";

export async function buildServer(deps: { sandbox: Sandbox; config: Config; logger?: boolean; live?: LiveBackend }) {
  const { sandbox, config } = deps;
  const app = Fastify({
    logger: deps.logger ?? true,
    bodyLimit: 1024 * 1024,
  });
  const queue = new JobQueue(config.maxConcurrent, config.maxQueued);

  await app.register(cors, { origin: config.corsOrigin });
  await app.register(rateLimit, { max: config.rateLimitPerMinute, timeWindow: "1 minute" });

  // What this runner can do beyond running code, so the site shows only the features that work (the browser-only build has none).
  const live = deps.live && config.live.enabled ? new LiveManager(deps.live, liveConfig(config), (msg, extra) => app.log.warn(extra ?? {}, msg)) : undefined;
  app.get("/capabilities", { config: { rateLimit: false } }, async () => ({ live: live !== undefined, ...(live ? { liveLimits: { idleMs: config.live.idleMs, totalMs: config.live.totalMs } } : {}) }));

  if (live) {
    await app.register(websocket, { options: { maxPayload: MAX_MESSAGE_BYTES } });
    app.addHook("onClose", async () => {
      await live.closeAll();
    });
    // A WebSocket is not covered by CORS: any page the learner has open could connect to this port. Only the site's own origins may.
    app.get("/live", { websocket: true }, (socket, req) => {
      const origin = req.headers.origin;
      if (typeof origin !== "string" || !config.corsOrigin.includes(origin)) {
        socket.close(1008, "origin not allowed");
        return;
      }
      const conn = live.open(
        {
          send: (text) => socket.send(text),
          close: () => socket.close(1000),
          get buffered() {
            return socket.bufferedAmount;
          },
        },
        req.ip,
      );
      socket.on("message", (data: Buffer, isBinary: boolean) => {
        if (isBinary) return socket.close(1003, "text only");
        conn.message(data.toString("utf8"));
      });
      socket.on("close", () => conn.closed());
      socket.on("error", () => conn.closed());
    });
  }

  app.get("/healthz", { config: { rateLimit: false } }, async () => ({ ok: true, ...queue.stats }));

  app.post("/run", async (req, reply) => {
    const parsed = runBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "invalid request",
        issues: parsed.error.issues.map((i) => `${i.path.join(".") || "(body)"}: ${i.message}`),
      });
    }
    const job = normalize(parsed.data, config);

    let raw;
    try {
      raw = await queue.run(() =>
        sandbox.execute({
          files: job.userFiles,
          testFiles: job.testFiles,
          flags: job.flags,
          libs: job.libs,
          analyzers: job.analyzers,
          stdin: job.stdin ?? "",
          mode: job.mode,
          limits: job.limits,
          ...(job.debugTest !== undefined ? { debugTest: job.debugTest } : {}),
          ...(job.watches !== undefined ? { watches: job.watches } : {}),
          ...(job.conditions !== undefined ? { conditions: job.conditions } : {}),
          ...(job.memory ? { memory: true } : {}),
          ...(job.analysis !== undefined ? { analysis: job.analysis } : {}),
        }),
      );
    } catch (e) {
      if (e instanceof QueueFullError) return reply.code(503).header("Retry-After", "2").send({ error: e.message });
      req.log.error(e, "sandbox failure");
      return reply.code(500).send({ error: "sandbox failure" });
    }

    if (raw.internalError) req.log.error({ internalError: raw.internalError }, "sandbox internal error");
    const { stdout, tests } = extractTestResults(raw.stdout);
    const result: RunResult = {
      compiled: raw.compiled,
      diagnostics: parseDiagnostics(raw.compileOutput),
      compileOutput: raw.compileOutput,
      // a recording's output offsets count the program's own output, so in debug mode it is passed on as written
      stdout: job.mode === "debug" ? raw.stdout : stdout,
      stderr: raw.stderr,
      tests,
      exitCode: raw.exitCode,
      signal: raw.signal,
      timedOut: raw.timedOut,
      timings: { compileMs: raw.compileMs, runMs: raw.runMs },
    };
    if (job.mode === "analyze") {
      const analysis = parseAnalysis(raw.analysis);
      if (analysis) result.analysis = analysis;
      else req.log.error("analysis failed validation");
    }
    if (job.mode === "debug" && raw.trace !== undefined) {
      const trace = parseTrace(raw.trace);
      if (trace) result.trace = trace;
      else req.log.error("debug trace failed validation");
    } else if (job.flags.some((f) => f.startsWith("-fsanitize="))) {
      const report = parseRuntimeReport(raw.stderr);
      if (report) result.report = report;
    }
    return result;
  });

  return app;
}
