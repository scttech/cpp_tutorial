# Fast path: reviewing a pull request

- **Read in this order:** the description (what it promises), the tests (what the author worried about, and what is missing), then the code.
- **Read code the way it fails:** every new loop, number and call: what if it is 0, huge, negative, never ends, or fails halfway? Check units where numbers cross a function boundary, and what a user-set value can do.
- **Check the edges:** who else depends on what changed (a new pure virtual function breaks every other implementer; search the whole project), and which settings can be silly.
- **Diff line numbers:** `@@ -old,n +new,n @@`; count down from the `+` number, skipping `-` lines. Comments use new-file lines.
- **Format:** `file:line: kind: what, why, what to do`. Kinds: `bug`, `risk`, `test`, `question`, `nit`. End with `verdict: approve` or `verdict: request-changes`.
- **Be precise:** do not flag a harmless rename; use `question` when unsure. A review of twenty comments hides the one that matters.
- **Grading:** a comment counts when file, nearby line (new file) and kind fit. Works: three of four bugs and a request-changes verdict. Robust: all four bugs, the interface risk and the missing test. Clean: at most two false claims.
