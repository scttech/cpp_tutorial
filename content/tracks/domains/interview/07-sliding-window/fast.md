# Fast path: sliding windows

- Keep a window `[left, right]` and move **both ends forward only**: each element enters once and leaves once, O(n) total (amortized), even with a `while` inside the `for`.
- **Fixed size k**: running sum; `sum += v[i] - v[i - k]`. Keep sums in `long long`.
- **Longest without repeats**: `last[256]` = last index of each byte (or -1); on a repeat inside the window, `left = last[c] + 1` (never move `left` backwards: `left = max(left, last[c] + 1)`). Index with `static_cast<unsigned char>(c)`: `char` may be signed.
- **Shortest with sum ≥ target** (positive values): add `v[right]`; `while (sum >= target)` record `right - left + 1`, subtract `v[left++]`.
- Return "no answer" explicitly: `std::optional` or a documented 0, never an uninitialized value.
