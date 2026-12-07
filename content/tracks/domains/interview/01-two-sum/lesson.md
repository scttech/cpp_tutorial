# Two Sum: trading memory for time

> **The interviewer says:** "Given an array of integers and a target, return the positions of two numbers that add up to the target."

It is the most asked warm-up question there is, because the obvious answer is O(n²) and the good one is O(n), and getting from one to the other shows how you think. This lesson is about saying that out loud, then writing the fast version so it survives every edge case.

## Clarify before you code

Ask, don't assume. Here are the answers for this lesson:

- **Is the array sorted?** No. (If it were, two pointers from both ends would do it in O(n) with no extra memory: you wrote that in the Big O lesson.)
- **Can a number be paired with itself?** No: two *different positions*. But two equal values at different positions are fine (`{3, 3}` with target 6).
- **Several answers?** Return the pair whose **second** position `j` is smallest; for that `j`, the smallest first position `i`. That is exactly the pair a left-to-right scan finds first.
- **No answer?** Return an empty `std::optional`.
- **How big can the numbers be?** Any `int`, and the target is a `long long`: `INT_MAX + INT_MAX` must work.

## Talk it through

1. **Brute force.** Try every pair: two nested loops, O(n²) time, O(1) memory. Say it, give its complexity, and say why you will not stop there: a million numbers is half a trillion pairs.
2. **The insight.** For each `nums[j]`, the partner you need is `target - nums[j]`: its *complement*. The question becomes "have I already seen the complement?", and a hash map answers that in O(1) on average.
3. **One pass.** Walk left to right. For each `nums[j]`: look up its complement among the numbers *before* it; if found, done. Otherwise remember `nums[j] → j`. O(n) time, O(n) memory: you **traded memory for time**, and you should say so.

## Your task

In `two_sum.hpp`:

| Function | Returns |
|---|---|
| `two_sum(nums, target)` | the first pair `{i, j}` (`i < j`) with `nums[i] + nums[j] == target`, as described above, or `std::nullopt` |
| `count_pairs(nums, target)` | how many pairs of positions `i < j` add up to `target` (`{2, 2, 2}` with target 4 has 3) |

## The tiers

- **Works**: small examples, no answer, the first answer when there are several.
- **Robust**: equal values, a value that would pair with itself, negatives, sums beyond `int`, complements beyond `int`.
- **Fast**: half a million numbers with the answer at the very end, and a million equal numbers to count: only a one-pass hash map finishes in time.
