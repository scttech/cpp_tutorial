# Review a pull request

> **PR #214 is waiting for you.** Sam changed how the device sends data: if the server does not answer, it now tries again. It "passes on my laptop". You are the reviewer. Read `PR.md`, then `PR.diff`, and write your review in `review.txt`.

Nothing in this lesson is compiled or run. A review is **reading**: you find the problems before they ship. The tree shows the code *before* the change; `PR.diff` is the change.

## 1. Read a diff

A unified diff is made of **hunks**. Each starts with a header like

```
@@ -29,10 +29,10 @@ ParsedConfig parse_config(const std::string& text) {
```

which says: this hunk covers lines 29 to 38 of the **old** file (`-29,10`) and lines 29 to 38 of the **new** file (`+29,10`). Under it, a line starting with `-` was removed, a line starting with `+` was added, and a line with a space is unchanged context. The line numbers of your comments are those of the **new** file: start at the `+` number of the hunk header and count down, skipping the `-` lines.

A new file (`/dev/null` on the `---` line) is all `+`, counted from 1.

Use the search (**Ctrl+Shift+F**) and the file tree as you would in a real review: the diff only shows what changed, and the problems are often in how the changed code meets the code around it.

## 2. A routine for reading a change

1. **Read the description first** (`PR.md`). What does the author say this does, and what do they promise? A promise is something you can check.
2. **Read the tests.** What is tested tells you what the author worried about. What is *not* tested is where the bugs are.
3. **Read the code the way it fails.** For every new loop, number, buffer, pointer and function call, ask: what if it is 0, 1, huge, negative, never ends, fails halfway?
4. **Check the edges of the change:** the interface other code depends on, the units of every number that crosses a boundary, the settings a user can set to something silly.
5. **Decide:** approve, or request changes.

## 3. How to write a comment

`file:line: kind: comment`

| Kind | Use it for |
|---|---|
| `bug` | The code does the wrong thing. |
| `risk` | It works here, but it can hurt something else, or later. |
| `test` | Something that should be tested is not. |
| `question` | You do not understand it yet. Ask before you accuse. |
| `nit` | A matter of taste or style. It never blocks the change. |

A good comment has **what, why and what to do**: "`delay_ms * 1000` turns 200 ms into 200 seconds; `wait_ms` takes milliseconds; pass `delay_ms`." A bad one says "this looks wrong".

Be exact and be kind. You are reviewing the code, not the person. Say what you found, not what Sam should have known.

Finish with the verdict:

- `verdict: approve` when you would be happy to ship it as it is;
- `verdict: request-changes` when something must be fixed first.

## 4. A review is not a list of everything you can find

Two kinds of mistakes, both common:

- **Missing the problem.** The code is hard to read and the description says it is fine. Read it anyway.
- **Flagging everything.** Twenty comments, nineteen of them noise, and the one that matters is lost. A rename that changes nothing is not a bug. If you are not sure, use `question`.

## 5. How this is graded

Your review is read as text. A comment counts for a problem in the PR when it names the **right file**, its **line is on or near the problem** (in the new file), and its **kind fits** (a bug may also be reported as a risk; a missing test must be a `test`). The words do not matter. One comment counts for one problem.

- **Works:** the line format is right, the verdict is `request-changes`, and you found at least three of the four bugs.
- **Robust:** you found all four bugs, the interface risk, and the missing test.
- **Clean:** at most two comments claim a problem that is not there, nothing is reported on the line that only renames a variable, and every comment says enough to act on.

The messages say what is missing, never where it is.

## Checklist

- [ ] You read `PR.md` and checked its promises against the code.
- [ ] You asked of each new loop and number: what if it goes wrong?
- [ ] You thought about who else depends on what changed (`README.md`, search).
- [ ] You looked at what the tests do **not** cover.
- [ ] Your comments say what, why and what to do. Your verdict fits what you found.
