# Fast path: heaps

- `std::priority_queue<T>` is a **max-heap**; `std::priority_queue<T, std::vector<T>, std::greater<T>>` is a min-heap. A custom comparator `cmp(a, b)` returns true when `a` should be **further from the top** than `b`: the element that is "largest" by it sits on top.
- **K largest**: a *min*-heap of size k. Push while smaller than k; then push only what beats `top()`, popping the top. O(n log k) time, O(k) memory; most elements cost one comparison.
- **Top k frequent**: `std::unordered_map<std::string, int>` counts, then the same selection on (count, word) with the tie rule in the comparator. Return in order by popping into a vector and reversing.
- **Running median**: max-heap `lower`, min-heap `upper`; push to `lower` if `x <= lower.top()`, else to `upper`; rebalance so sizes differ by at most 1. Median: the bigger heap's top, or the mean of both tops (compute in `long long` / `double`: `INT_MAX + INT_MAX` overflows `int`).
- `std::nth_element` and `std::partial_sort` also solve "k largest" when the data is in memory.
