# Debug a crash report

> **INC-731:** "Device 7 restarts every few minutes. The others are fine." Support attached a sanitizer report. Open `CRASH.md` first, then follow it down to the cause, prove it with a test, and fix it without changing a byte of the wire format.

This lesson builds a **test program** with **AddressSanitizer** and **UBSan** switched on, so memory errors stop the program with a report. They need a native build, so this lesson runs on the Docker runner, not in the browser-only build. **Run** and **Run Tests** both build the tests. `main.cpp` is not in the tree, as in lesson 2.

## 1. Read the report from the top

An AddressSanitizer report is a short story with a fixed shape. Read the lines in this order:

| Part | In INC-731 | What it tells you |
|---|---|---|
| **What happened** | `heap-buffer-overflow`, `WRITE of size 1` | A byte was written outside a heap block. |
| **Where it happened** | `#0 ... encode_packet ... packet.cpp:61:8`, then `#1 Agent::tick` | The top frame is the line that did the bad write. Each line below it is the caller. |
| **Which buffer** | `0 bytes after 78-byte region` | The write landed right after a block of **78 bytes**. |
| **Who made the buffer** | `allocated by ... packet.cpp:49` | The `new[]` that sized it. |

Two things matter here. The bad write is on line 61, but a buffer is *sized* on line 49. When a write is out of bounds, the question is always: **who decided how big the buffer would be, and why is that not the number of bytes written?**

The line where ASan stops is the first write that is **outside** the buffer. It is often not the line that is wrong. Here a mistake early on shifted every later write by one byte, and ASan only complained when a write fell off the end.

## 2. Reproduce it with a test, on the code you were given

You do not need the whole device. The crash is inside `encode_packet`, so a **unit test** of that function with the same inputs is enough. The config is in `repro.cfg` (`name=furnace-room-07-east-wing-boiler`). Write the test before you change anything, and watch it fail. Under ASan a failing test is not an assertion failure: it is a crash with a report. That counts.

Which input matters? The report says the buffer was 78 bytes. Work out what a correct packet would need for this device (4 header bytes, the name, 2 for the count, 10 per reading, 1 for the checksum) and compare. The difference is the name.

## 3. Find the cause

Read `beacon/packet.cpp` with the numbers from the report in your head. Two functions describe the same packet: `packet_size` says how many bytes there will be, and `put_name` writes them. They must agree. They do not:

- one of them works with the whole name;
- the other works with a number left over from an old limit (BCN-12: "device names are at most 31 characters").

For names up to 31 characters the two agree, so every device but device 7 works. Device 7's name has 32.

## 4. Fix the cause, not the symptom

Tempting fixes, and why they fail:

- **Make the buffer bigger** (`+ 64`). The crash goes away for this name, and returns for the next one. The buffer must be as big as what is written into it.
- **Cut the name at 31 characters.** Nothing overflows any more, but the server now shows a different name, and the wire format has changed (the length byte lies).
- **Change `agent.cpp` so it never sends such a name.** Other callers of `encode_packet` still crash.

The right fix is one number, worked out **once**, from the name itself, and used for both the buffer and the writes.

## 5. Which commit did it? `git bisect`

`BISECT.md` has the history and a transcript of a `git bisect` session. Read it, answer the three questions in `answers.txt`, and notice what bisect did **not** tell you: it found the commit that made the bug *reachable* (it raised the longest allowed name from 31 to 64), not the line that is wrong.

## 6. How this is graded

- **Your tests** are run against hidden altered copies of `packet.cpp`: the original bug, a fix that handles only 32 characters, and a fix that cuts the name. Your tests must pass on your code and **fail (or crash)** on each of those.
- **Hidden checks** run your `packet.cpp` under ASan: names from 0 to 255 characters, the exact bytes of a short name, the device loop with `repro.cfg`, and your `answers.txt`.
- **Clean:** no magic numbers left in the size calculation, and your tests compile without warnings.

## Checklist

- [ ] You read the report: what, where, which buffer, who allocated it.
- [ ] A test of your own fails (crashes) on the code you were given.
- [ ] One size, computed once from the name, used for the buffer **and** the writes.
- [ ] The packet for a short name is byte for byte unchanged.
- [ ] `answers.txt` is filled in.
