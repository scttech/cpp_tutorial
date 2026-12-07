# Merge Intervals: sort first, then sweep

> **The interviewer says:** "Given a list of meetings as [start, end] times, merge the overlapping ones."

`[1,3] [2,6] [8,10] [15,18]` becomes `[1,6] [8,10] [15,18]`. The pattern (sort by start, then sweep once, keeping the interval you are building) solves a whole family of questions: calendar free slots, merging IP ranges, how many meeting rooms you need.

## Clarify before you code

- **Closed intervals.** `[start, end]` includes both ends, and `start <= end`. A single point `[4,4]` is a valid interval.
- **Do touching intervals merge?** Yes: `[1,3]` and `[3,5]` share the point 3, so they become `[1,5]`. (`[1,3]` and `[4,5]` do not touch.)
- **Is the input sorted?** No. The output must be sorted by start, with no two intervals overlapping or touching.
- **Values?** Any `int`, including `INT_MIN` and `INT_MAX`.

## Talk it through

1. **Brute force.** Compare every pair and merge the overlapping ones, repeating until nothing changes: O(n²) or worse.
2. **Sort by start.** After sorting, an interval can only overlap the one you are currently building (everything earlier has already been closed off).
3. **Sweep.** Keep `cur`. For the next interval `x`: if `x.start <= cur.end`, they overlap: extend `cur.end` to `max(cur.end, x.end)` (`x` may lie entirely inside `cur`). Otherwise `cur` is finished: output it and start a new `cur = x`. O(n log n) for the sort, O(n) for the sweep.

**Follow-up: insert.** If the list is *already* merged and sorted, adding one new interval does not need a sort: copy the intervals that end before it, merge everything that overlaps it, copy the rest. O(n).

## Your task

In `intervals.hpp` (`struct Interval { int start; int end; };` with `==` defined):

| Function | Returns |
|---|---|
| `merge(intervals)` | the merged intervals, sorted by start; the input may be in any order |
| `insert(sorted, x)` | `sorted` is already merged and sorted; the result of adding `x` to it, merged and sorted |
| `covered_length(intervals)` | how many integer points the union covers (`[1,3]` covers 3 points: 1, 2, 3), as a `long long` |

## The tiers

- **Works**: the classic example, nested intervals, already-sorted and unsorted input.
- **Robust**: empty input, single points, touching intervals, duplicates, `INT_MIN` and `INT_MAX` ends, `insert` at the front, the back and across everything.
- **Fast**: a million intervals in random order (only sort-then-sweep finishes in time), and a few hundred inserts into a merged list of fifty thousand.
