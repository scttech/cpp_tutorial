# CPP: From Zero to Hero

[![Pages](https://github.com/scttech/cpp_tutorial/actions/workflows/pages.yml/badge.svg)](https://github.com/scttech/cpp_tutorial/actions/workflows/pages.yml)


## What is this?

An interactive C++ course: write code in the browser, run it against real unit tests, get immediate feedback.

It is meant as a way to learn C++, the full course needs a server (run through Docker) to complete all the lessons.

**[Try the live demo](https://scttech.github.io/cpp_tutorial/)**: the static build, with the compiler running in your browser (no install). Some lessons need the full Docker build and are greyed out there. See [Two ways to run it](#two-ways-to-run-it).

## Why?

Personally, I enjoy working on code and using projects to gain a better understanding of the language, syntax, tools available, etc.

Books and videos are great resources but having that hands on experience really helps my learning.

I wanted to create a way to refresh and expand my C++ knowledge as I have been working with other languages lately.

## Two ways to run it

| | **Static build** (GitHub Pages) | **Full build** (docker-compose) |
|---|---|---|
| Compiler | Clang compiled to WebAssembly, in your browser | Real Clang 18 / GCC 14 in a sandbox container |
| Exceptions (`try`/`catch`) | No | Yes |
| Threads / concurrency | No | Yes |
| Sanitizers (ASan/UBSan/TSan) | No | Yes (AddressSanitizer, LeakSanitizer and UBSan; reports explained in plain language) |
| Debugger (Playground and lessons) | No | Yes: the run is recorded under gdb, then stepped through forwards and backwards (call stack, variables, output, breakpoints). On a lesson, Debug records what Run runs, and "Debug this test" records one failing test (only your code; the hidden test's verdict at the end). Watch expressions (`v.size()`, `arr[i] * 2`) are evaluated at every step, marked when they change, with "run until it changes" in both directions. Breakpoints can have a condition and a hit count. A memory view lays out the stack, globals and heap with each value's address and bytes, and arrows from pointers to what they point at. A print box evaluates one expression at the current step and keeps the answers listed |
| First load | ~90 MB toolchain download (cached) | Nothing to download |
| Lessons needing the server | Shown greyed out, marked "server needed" | Available |

The static build is meant to be deployed to GitHub Pages by [.github/workflows/pages.yml](.github/workflows/pages.yml) on
every push to `master`, so it tracks the docker-compose version. Lessons the browser compiler cannot teach are greyed out and marked
"server needed". Which ones is decided by a compatibility check, not by hand: it runs every lesson's starter, solution
and mutants through the in-browser runner and writes [content/wasm-compat.json](content/wasm-compat.json). The workflow
fails if that file is stale, so a new lesson needs no other change. Both builds share the same UI, lesson format and
`Runner` interface.

Known differences in the browser build: it is 32-bit (`size_t` and pointers are 4 bytes), `std::from_chars` for
floating point is missing, and there are no exceptions, threads or sanitizers. A null-pointer read does not crash.
Completing a module by finishing every lesson is not possible while one of its lessons is greyed out; the test-out
still completes it. All of Module 4 needs the sanitizers, so the static build shows it greyed out.

## Layout

| Path | What |
|---|---|
| `app/` | Vite + React + TypeScript front end |
| `runner-service/` | Node/Fastify API: validates requests, runs each job in a fresh sandbox container |
| `runner-image/` | The sandbox image (Clang, GCC, GoogleTest/GoogleMock, Catch2, doctest, clang-tidy, clang-format, cppcheck, and the in-container job runner) |
| `code-safety/` | Static-analysis module (pure TypeScript and data, no dependency on the app): maps findings onto CWE, CERT, MISRA, AUTOSAR and DO-178C. Its own README says what it does and does not claim |
| `wasm-runner/` | In-browser runner (Clang/LLD as WebAssembly via browsercc + WASI); also runs in Node for the compatibility check |
| `spike/` | M0 feasibility spike (superseded by `wasm-runner/`) |
| `docker-compose.yml` | The site (`web`, nginx), the runner service and the Docker socket proxy |
| `web/` | Dockerfile and nginx config for serving the production build |

## Run the backend

```bash
docker compose --profile build-only build   # builds zth-sandbox and the runner
docker compose up -d runner                 # API on http://localhost:8080
curl localhost:8080/healthz
curl localhost:8080/capabilities            # {"live":true}: this runner can also keep a program running under gdb (live debugging)
```

Live debugging (a **⚡ Live debug** button next to Debug in the Playground and on lesson pages, shown only when the runner offers it; a WebSocket at `/live`, Docker only) keeps one sandbox container per session, with the same limits as a normal run. Settings, all optional:
`LIVE_ENABLED=0` turns it off, `LIVE_MAX_SESSIONS` (3) and `LIVE_MAX_PER_CLIENT` (1) cap sessions, `LIVE_IDLE_MS` (120000) ends a session with no command for that long, `LIVE_TOTAL_MS` (600000) is the longest a session may last, `LIVE_MEMORY_MB` (256) and `LIVE_MAX_OUTPUT_BYTES` (262144) limit the container. Only the site's own origins (`CORS_ORIGIN`) may connect.

Code style (Settings > Code style): the editor indents and formats to one of seven clang-format presets (Google by default, then LLVM, Mozilla, WebKit, Microsoft, GNU, Stroustrup). A **Format** button on lesson pages and in the Playground, and Shift+Alt+F, format the code; an optional setting formats it when you press Run or Run Tests. While you type, code the style would lay out differently gets a blue underline (on by default, one checkbox turns it off), and Ctrl+. offers to fix that spot or format the file; nothing changes unless you accept. clang-format runs as WebAssembly in the browser (about 2.7 MB, fetched the first time it is used), so it works in the browser-only build too and needs no runner. The style never affects a lesson's tests, and a lesson that grades the layout against its own `format.yaml` (Sprint week) is not reformatted for you.

Static analysis (the **🛡 Safety** button in the Playground and on lesson pages) sends mode `analyze` to the runner: clang-tidy and cppcheck run over the code in a throwaway container, nothing is compiled or run, and the structured findings come back. The quick pattern checks run in the browser as you type and need no runner. See [code-safety/README.md](code-safety/README.md) for the standards, the catalog and, importantly, the limits.

## Build the static (in-browser) version locally

```bash
cd app
VITE_RUNNER=wasm npm run build        # or: VITE_RUNNER=wasm npx vite build --outDir dist-wasm
npx vite preview --port 4173          # serves app/dist; the first visit downloads ~90 MB of compiler
cd ../tools/e2e && node wasm.mjs      # drives it in a browser (APP_URL defaults to http://localhost:4173)
```

## Run everything in Docker (no dev server)

```bash
docker compose --profile build-only build   # once: the code sandbox image
docker compose up -d --build                # the site on http://localhost:5173 and the runner on http://localhost:8080
docker compose up -d --build web            # after changing code or content: rebuild just the site
docker compose down                         # stop it
```

The `web` service is the production build served by nginx (non-root, read-only, localhost only). Both services restart on their own
(`restart: unless-stopped`), so they come back after a reboot. It uses the same address as `npm run dev` (port 5173), so your saved
progress is shared and only one of the two can run at a time. The site in the container is a frozen copy: rebuild it to see changes.
`VITE_RUNNER_URL` (default `http://localhost:8080`) sets where the browser looks for the runner when the image is built.

## Run the front end

```bash
cd app
npm install
npm run dev          # http://localhost:5173  (expects the runner on http://localhost:8080)
```

Open the course map, pick **Hello, World**, edit the code, and use **Run** (Ctrl+Enter) or **Run Tests** (Ctrl+Shift+Enter).
Set `VITE_RUNNER_URL` to point the app at a runner on a different host.

## Verify everything

```bash
cd code-safety && npm install && npm test             # the safety catalog, pattern matcher, finding merge and report
cd app && npm test                                   # 119 unit tests: badge engine, streaks, run recording, import validation, friendly-rule matching
cd tools/validate-content && npm install && npm run validate   # the harness itself (allocation tracking, sanitizers), every lesson (starter fails, solution passes, mutants fail), every friendly rule vs real Clang, every sanitizer rule vs real sanitizer output
cd tools/e2e && npm install && npx playwright install chromium && npm test   # drives the real UI in a browser (16 scripts built on tools/e2e/lib.mjs; wasm.mjs separately, see above)
cd wasm-runner && npm install && npm test            # the in-browser (WASM) runner on small programs; no Docker needed
cd tools/validate-content && npm run compat          # which lessons run in the browser? (incremental; writes content/wasm-compat.json)
cd runner-service && npx tsc --noEmit && npm run build && npm test   # the runner's type check, the exact build the Dockerfile runs, and its unit tests
cd runner-service && npm run test:integration        # the sandbox, limits, debugger and analysis engines for real (needs Docker and the zth-sandbox image)
cd tools/validate-content && npm run steps           # lessons cut into steps: the markers in lesson.md, the step list and the test-name prefixes agree (no Docker; see content/AUTHORING.md)
cd tools/validate-content && npm run safety          # every lesson's solution through the static analysis; fails on a finding not in content/safety-baseline.json
```

The validator, the safety check and e2e need the runner (`docker compose up -d runner`); e2e also needs the site on http://localhost:5173 (the dev server or the `web` container). Set `SHOTS=<dir>` to save screenshots.

`npm run safety` is a ratchet: the course's own model answers may contain hazards on purpose (a lesson on raw pointers uses raw `new`), and those are recorded in the baseline. A new finding fails the run; decide whether to fix the solution or accept it with `npm run safety:update` and review the baseline diff. CI runs the runner checks in the `verify` job, and the image build, integration tests and safety check in the `docker` job ([.github/workflows/pages.yml](.github/workflows/pages.yml)).

## Security model

Untrusted code is compiled and run inside a **new container per job**, with: no network, read-only root filesystem,
size-capped tmpfs for `/work` and `/tmp`, all Linux capabilities dropped, `no-new-privileges`, non-root user (10001),
PID / memory / CPU limits, no swap, a wall-clock timeout and an output cap. The container is always removed afterwards.
The API additionally allow-lists compiler flags, validates file names and sizes, clamps limits to server ceilings,
rate-limits clients and bounds the job queue.

**Residual risks (read before exposing this to anyone you don't trust):**
- The runner talks to Docker through `tecnativa/docker-socket-proxy`, which filters by URL path only. Because the
  runner must be allowed to create containers, a *compromised runner service* could ask Docker for a privileged
  container, which is host-root equivalent. The runner is hardened (read-only, no capabilities, validated input), but
  this is the weakest link. Mitigations for a real deployment: rootless Docker, Sysbox, or an authorization plugin.
- Standard containers share the host kernel. For stronger isolation of the *sandboxes*, set `SANDBOX_RUNTIME=runsc`
  to run them under [gVisor](https://gvisor.dev) (Linux hosts; not tested on Docker Desktop for Windows).
- This is designed for local / trusted use. Do not put it on the public internet as-is.
