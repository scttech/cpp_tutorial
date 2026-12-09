# Fast path: debugging a crash report

- **Read the sanitizer report in order:** the kind of error, the top stack frame (where), `N bytes after M-byte region` (which buffer, and by how much), and `allocated by` (who sized it).
- **The reported line is the first bad write, not always the wrong line.** Ask: who decided the buffer size, and why is it not the number of bytes written? Here `packet_size` used a leftover limit of 31 characters and `put_name` wrote the whole name.
- **Reproduce first, at the lowest level that shows it:** a unit test of `encode_packet` with a 32-character name. Under ASan the failing test is a crash.
- **Fix the cause:** compute the size once from `device.size()` and use it for the buffer and the writes. Do not pad the buffer, cut the name, or filter in the caller; the wire format stays byte for byte the same.
- **Test the boundaries:** 31, 32, 33, 64 and 255 characters, and decode what you encode.
- **`git bisect`:** needs a deterministic repro and commits that build. It finds the commit that made the bug reachable (names up to 64 allowed), which is not always the line to fix. Builds needed: about log2(N), so 10 for 1000 commits.
- **Grading:** your tests must pass on your code and fail on three hidden altered copies; hidden ASan checks run your `packet.cpp`; `answers.txt` is read.
