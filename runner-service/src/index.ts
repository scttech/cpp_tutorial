import Docker from "dockerode";
import { config } from "./config.js";
import { DockerLiveBackend } from "./liveDocker.js";
import { DockerSandbox } from "./sandbox.js";
import { buildServer } from "./server.js";

// DOCKER_HOST (e.g. tcp://socket-proxy:2375) is honoured by dockerode via docker-modem.
const docker = new Docker();
const liveBackend = new DockerLiveBackend(docker, config);
// A live session left by a service that stopped or crashed would keep its container (and its CPU) for as long as it lived.
if (config.live.enabled) await liveBackend.sweep().catch(() => {});
const app = await buildServer({ sandbox: new DockerSandbox(docker, config), config, live: liveBackend });

const stop = async () => {
  await app.close();
  process.exit(0);
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);

await app.listen({ port: config.port, host: config.host });
