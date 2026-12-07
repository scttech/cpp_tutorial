# Balanced Brackets: a stack in disguise

> **The interviewer says:** "Given a string of brackets, tell me whether every opening bracket is closed in the right order."

`([]{})` is balanced; `([)]` is not, even though it has one of each. The question checks whether you recognize a **last in, first out** structure when you see one: the bracket that must close next is always the most recently opened one, which is exactly what a stack gives you.

## Clarify before you code

- **Which brackets?** `()`, `[]` and `{}`. Every other character (letters, spaces, operators) is ignored, so this also checks code like `f(a[i], {1, 2})`.
- **Is the empty string balanced?** Yes.
- **What should an error say?** Besides yes or no, a real tool reports *where* it went wrong. See `first_error` below.

## Talk it through

1. **Counting is not enough.** One counter per bracket kind accepts `([)]`: the counts match, the order does not. Say this out loud: it shows you thought about the counterexample.
2. **Repeatedly delete `()`, `[]`, `{}` pairs** until nothing changes. Correct, but each pass is O(n) and there can be n/2 passes: O(n²).
3. **A stack.** Push each opener. On a closer, the top of the stack must be its matching opener: pop it. Anything else is an error. At the end, the stack must be empty. One pass, O(n) time, O(depth) memory.

## Your task

In `brackets.hpp`:

| Function | Returns |
|---|---|
| `balanced(s)` | whether every bracket in `s` is matched and properly nested |
| `first_error(s)` | `std::nullopt` if balanced; otherwise the position of the first problem: a closer that does not match the innermost open bracket (or has none open), or, if every closer was fine, the **earliest opener left unclosed** |
| `max_depth(s)` | the deepest nesting reached (`"a(b[c])"` is 2); `-1` if `s` is not balanced |

For example, `first_error("(]")` is 1 (the `]` does not match `(`), and `first_error("((x)")` is 0 (the outer `(` is never closed; it is the earliest opener still open).

## The tiers

- **Works**: balanced and unbalanced examples, the three bracket kinds, depth.
- **Robust**: empty strings, non-bracket characters, a closer with nothing open, leftovers at the end, the exact error positions.
- **Fast**: a two-million-character string nested a million deep. Deleting pairs over and over is too slow, and a recursive checker runs out of stack.
