import type Docker from "dockerode";
import { PassThrough } from "node:stream";
import type { Config } from "./config.js";
import type { LiveBackend, LiveHandlers, LiveJob, LiveProcess } from "./live.js";
import { sandboxContainerSpec } from "./sandbox.js";

const MARKER = "@@LIVE ";
/** One event is at most this long (a stop with the memory view on is a few hundred kilobytes). */
const MAX_LINE = 8 * 1024 * 1024;
const NOISE_CAP = 600;

/** A live session's container: made like every sandbox (see sandboxContainerSpec), kept open, and spoken to over its stdin and stdout.
 * The docker socket proxy allows no `exec`, so the session talks to the program's debugger through the attached streams. */
export class DockerLiveBackend implements LiveBackend {
  constructor(
    private readonly docker: Docker,
    private readonly cfg: Config,
  ) {}

  async start(job: LiveJob, h: LiveHandlers): Promise<LiveProcess> {
    const container = await this.docker.createContainer(
      sandboxContainerSpec(this.cfg, job.limits.memoryMb, { "zth.sandbox": "1", "zth.live": "1" }),
    );
    let removed: Promise<void> | undefined;
    let over = false;
    const kill = () =>
      (removed ??= (async () => {
        over = true;
        await container.remove({ force: true }).catch(() => {});
      })());

    try {
      const stream = await container.attach({ stream: true, stdin: true, stdout: true, stderr: true, hijack: true });
      stream.on("error", () => {});
      const out = new PassThrough();
      const err = new PassThrough();
      this.docker.modem.demuxStream(stream, out, err);

      let stderr = "";
      err.on("data", (b: Buffer) => {
        stderr = (stderr + b.toString("utf8")).slice(-NOISE_CAP);
      });
      // Lines that are not events (the sandbox's own JSON when it fails before going live) say why nothing happened.
      let noise = "";
      let sawEnd = false;
      let pending = "";
      out.on("data", (b: Buffer) => {
        if (over) return;
        pending += b.toString("utf8");
        let nl: number;
        while ((nl = pending.indexOf("\n")) >= 0) {
          const line = pending.slice(0, nl);
          pending = pending.slice(nl + 1);
          if (!line.startsWith(MARKER)) {
            noise = (noise + line).slice(0, NOISE_CAP);
            continue;
          }
          try {
            const ev = JSON.parse(line.slice(MARKER.length)) as Record<string, unknown>;
            if (ev.e === "ended") sawEnd = true;
            h.onEvent(ev);
          } catch {
            // a damaged line: skip it
          }
        }
        if (pending.length > MAX_LINE) {
          pending = "";
          void kill().then(() => h.onEnd());
        }
      });

      await container.start();
      stream.write("@@JOB " + JSON.stringify(job) + "\n");

      void container
        .wait()
        .catch(() => {})
        .then(() => {
          if (over) return;
          if (!sawEnd) h.onEvent({ e: "error", message: `The debugger stopped unexpectedly. ${noise || stderr}`.trim(), fatal: true });
          h.onEnd();
        });

      return {
        send: (line) => {
          if (!over) stream.write(line + "\n");
        },
        kill,
      };
    } catch (e) {
      await kill();
      throw e;
    }
  }

  /** Removes the live containers an earlier run of the service left behind (it was stopped or crashed mid-session). */
  async sweep(): Promise<number> {
    const left = await this.docker.listContainers({ all: true, filters: { label: ["zth.live=1"] } });
    await Promise.all(left.map((c) => this.docker.getContainer(c.Id).remove({ force: true }).catch(() => {})));
    return left.length;
  }
}
