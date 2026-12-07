# Fast path: Two Sum

- **Brute force** is two nested loops: O(n²). Say it first, with its cost, then improve it.
- **Complement lookup**: for each `nums[j]`, look for `target - nums[j]` among the numbers already seen, in a `std::unordered_map<long long, std::size_t>` (value → first position). O(n) time, O(n) memory.
- **Look up before you insert**, so a number never pairs with itself; `emplace` (not `operator[] =`) keeps the *first* position of a repeated value.
- Compute in `long long`: `target - nums[j]` may not fit in an `int`, and the key type must hold it.
- `count_pairs`: map value → how many times seen; for each `x`, add the count of `target - x`, then count `x`. Pairs of equal values are counted with multiplicity.
- `reserve(n)` up front avoids rehashing while the map grows.
