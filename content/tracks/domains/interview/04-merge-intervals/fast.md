# Fast path: merge intervals

- **Sort by start** (`std::sort` with a lambda comparing `start`), then sweep once keeping the interval being built.
- Overlap (closed intervals, touching counts): `next.start <= cur.end`. Then `cur.end = std::max(cur.end, next.end)`: the next interval may be nested inside `cur`.
- Otherwise push `cur` and start over with `next`. Push the last `cur` after the loop. O(n log n).
- **Insert into a merged, sorted list**: copy those that end before `x.start`, merge all that start at or before `x.end` into `x`, copy the rest. O(n), no sort. `std::lower_bound` can find the first candidate in O(log n).
- Lengths: `end - start + 1` can exceed `int` (`[INT_MIN, INT_MAX]` has 2³² points): compute in `long long`.
- Take the input by value (`std::vector<Interval> v`) when you need a sorted copy anyway: callers can move into it.
