# Fast path: Big O in one screen

- **Big O** describes how the number of steps **grows** with the input size n: count the steps as a formula in n, keep the fastest-growing term, drop constant factors. `3n + 10` is O(n); `n(n−1)/2` is O(n²).
- **Sequence adds** (the bigger term wins); **nesting multiplies** (a loop in a loop is O(n²)).
- **log₂(n)** = how many times n halves down to 1 (≈ 20 for a million). Any loop that halves what is left is O(log n). The base does not matter in Big O.
- Common classes: O(1) indexing, O(log n) binary search / `std::map`, O(n) one pass, O(n log n) `std::sort`, O(n²) nested loops, O(2ⁿ) all subsets.
- **Amortized O(1)** (`push_back`): occasional expensive steps average out over any sequence of operations.
- Watch for **hidden O(n) calls** in loops: `std::find`, `erase`/`insert` at the front, `s = s + x`.
- The task: a `Probe` counts element reads. Write `halvings` (⌊log₂ n⌋), a binary-search `lower_bound_index` (≈ log₂ n reads), and two-pointer `has_pair_with_sum` and one-pass `count_distinct` on sorted input (O(n) reads). Add in `long long`.
