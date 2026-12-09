# beacon

The agent that runs on our sensor boxes. Every few seconds it takes a reading, keeps the latest ones in a ring buffer, and
sends them to the telemetry server in batches. It runs on the device, so memory is tight and there are no exceptions.

## Layout

| Path | What lives there |
| --- | --- |
| `beacon/types.hpp` | `Reading`: one sample (the value is in **tenths** of a degree). |
| `beacon/config.*` | `parse_config()`: the `key=value` config file of a device. |
| `beacon/ring.hpp` | `ReadingRing`: the latest readings, oldest dropped first. |
| `beacon/sensor.hpp` | `FakeSensor`: a pretend sensor for tests and demos. |
| `beacon/packet.*` | `encode_packet()` and `decode_packet()`: the **wire format** the server parses. |
| `beacon/transport.hpp` | `Transport` (where packets go) and `FakeTransport` (for tests). |
| `beacon/agent.*` | `Agent`: sample, batch, send. |
| `tests/` | Our tests. |

## Rules of the house

- **The wire format is a contract with the server.** The byte layout in `beacon/packet.hpp` may not change. If the server
  cannot parse a packet, the device is silent and nobody notices for days.
- **No exceptions** on the device (they are compiled out of the firmware). Failure is a return value.
- Every bug fix comes with a test that fails without the fix.

## Notes

This snapshot is built with AddressSanitizer and UBSan (the flags are in the lesson), so memory errors stop the program
with a report instead of corrupting data quietly. The incident that is open now is in `CRASH.md`.
