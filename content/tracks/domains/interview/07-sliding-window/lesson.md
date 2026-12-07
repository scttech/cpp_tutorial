# Sliding Windows: two pointers that never go back

> **The interviewer says:** "Find the length of the longest substring without repeating characters."

The brute force checks every substring: O(n²) substrings, each checked in up to O(n). The sliding window keeps **one** substring, `[left, right]`, and only ever moves its ends forward. Each character enters the window once and leaves it at most once, so the whole scan is O(n), even though there is a loop inside a loop. Explaining that last sentence (why the inner loop does not make it O(n²)) is what interviewers listen for: it is **amortized** analysis.

## Talk it through

**Fixed-size window: the maximum sum of k consecutive numbers.** Sum the first k. Then slide: add the number entering on the right, subtract the one leaving on the left. O(n) instead of O(n·k).

**Variable window, growing until it breaks: longest substring without repeats.** Move `right` forward one character at a time. If that character is already inside the window, move `left` to just past its previous occurrence. Remembering the **last index** of each character (an array of 256 for bytes) makes that jump O(1). The answer is the largest `right - left + 1` seen.

**Variable window, shrinking while it holds: the shortest run with sum ≥ target** (all numbers positive). Grow `right`, adding to the sum; **while** the sum is at least the target, record the length and shrink from the left. With positive numbers, shrinking can only lower the sum, which is what makes the window valid. (With negative numbers the window trick breaks: say so if asked.)

## Your task

In `window.hpp`:

| Function | Returns |
|---|---|
| `longest_unique(s)` | the length of the longest run of `s` with no byte repeated |
| `max_window_sum(v, k)` | the largest sum of `k` consecutive elements; `std::nullopt` if `k` is 0 or larger than `v.size()` |
| `shortest_at_least(positive, target)` | the length of the shortest run of consecutive elements whose sum is at least `target`; 0 if there is none. All elements are positive. |

## The tiers

- **Works**: the classic examples.
- **Robust**: empty input, `k` of 0 and too large, all equal characters, all different, bytes above 127, sums beyond `int`, a target no run reaches, a single element that is enough.
- **Fast**: two million characters and two million numbers, with windows of a million: only windows that never move backwards finish in time.
