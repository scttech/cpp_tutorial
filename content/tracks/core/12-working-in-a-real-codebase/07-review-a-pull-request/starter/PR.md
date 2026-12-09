# PR #214: Retry failed sends with backoff

**Author:** Sam   **Reviewers:** you   **Base:** main

## Why

When the telemetry server is down or the network drops, `Agent::tick` sends a batch once and forgets it. Support keeps
asking us for the readings from the outage. This change retries a failed send, waiting longer each time, so a short
outage does not lose data.

## What changed

- **Config:** two new settings. `retry_ms` is the first wait (default 200 ms) and doubles on each retry. `max_retries`
  is how often a packet is sent before giving up (default 5).
- **`Transport`:** a new `wait_ms(ms)` so the agent can pause between tries without knowing how the platform sleeps.
  `FakeTransport` implements it and can now be told to fail the first N sends.
- **`Agent`:** `send_with_retries()` does the loop.
- **Tests:** one new test file.
- Also renamed a local variable in `parse_config` while I was there.

## Notes

- **Readings are never dropped**: that is the whole point of this PR.
- Tested on my laptop with the fake transport; it passes.
- No change to the wire format.

## Checklist

- [x] Tests added
- [x] Builds
- [ ] Reviewed by someone who does not work on the agent
