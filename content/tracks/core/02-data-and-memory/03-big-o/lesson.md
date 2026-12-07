# Big O: counting steps

Two programs can give the same answer and still be worlds apart: one finishes instantly on a million items, the other
takes an hour. **Big O notation** is how programmers describe that difference. It does not measure seconds; it
describes **how the number of steps grows as the input grows**.

## Count the steps, keep the shape

Call the size of the input **n** (the number of elements, characters, vertices…). To find the Big O of some code:

1. **Count** how many times the basic step runs, as a formula in n.
2. **Keep only the fastest-growing term**, and **drop constant factors**.

So `3n + 10` steps is **O(n)**, and `n²/2 − n/2` is **O(n²)**. The constants matter for real speed, but they do not
change how the cost *grows*: double n and an O(n) loop takes about twice as long whatever its constant is.

```cpp
int sum = 0;
for (int x : v) sum += x;           // n steps: O(n)

for (int i = 0; i < n; ++i)
    for (int j = 0; j < n; ++j)
        work();                     // n steps, n times: n × n = O(n²)

for (int i = 0; i < n; ++i)
    for (int j = 0; j < i; ++j)
        work();                     // 0 + 1 + … + (n−1) = n(n−1)/2: still O(n²)
```

Two pieces of code **one after the other** add up, and the bigger term wins: an O(n) loop followed by an O(n²) loop is
O(n²). A loop **inside** another loop multiplies.

## Logarithms, without the fear

**log₂(n)** ("log base 2 of n") answers one question: *how many times can you halve n before you reach 1?*

```text
n = 16:  16 → 8 → 4 → 2 → 1        4 halvings, and 2⁴ = 16, so log₂(16) = 4
n = 1,000,000:                     about 20 halvings, because 2²⁰ ≈ 1,000,000
```

So any loop that **halves** what is left each time runs about log₂(n) times. That is tiny: squaring n only *doubles*
the work. In Big O the base does not matter (log₂ and log₁₀ differ only by a constant factor), so you just write
**O(log n)**.

### Worked example: binary search

To find `x` in a **sorted** array, look at the middle element. If it is smaller than `x`, the answer is in the right
half; otherwise in the left half. Either way, half of the range is gone after one comparison:

| Step | Elements left (n = 1,000,000) |
|---|---|
| 0 | 1,000,000 |
| 1 | 500,000 |
| 2 | 250,000 |
| … | … |
| 20 | 1 |

After k steps about n / 2ᵏ elements are left. We stop at 1 element: n / 2ᵏ = 1, so k = log₂(n) ≈ **20 comparisons**,
where a front-to-back scan might need a million. Binary search is **O(log n)**.

## The usual suspects

| Big O | Name | Typical code | n = 1,000 | n = 1,000,000 |
|---|---|---|---|---|
| O(1) | constant | `v[i]`, `push_back` (amortized) | 1 | 1 |
| O(log n) | logarithmic | binary search, `std::map` lookup | ~10 | ~20 |
| O(n) | linear | one loop over the data | 1,000 | 1,000,000 |
| O(n log n) | "n log n" | good sorting (`std::sort`) | ~10,000 | ~20,000,000 |
| O(n²) | quadratic | a loop inside a loop | 1,000,000 | 1,000,000,000,000 |
| O(2ⁿ) | exponential | trying every subset | way too many | way too many |

At a billion simple steps per second, the O(n²) column for a million items is about **17 minutes**. The O(n log n)
column is about **0.02 seconds**. That is why choosing the algorithm usually matters more than tuning it.

## Amortized cost

Some operations are usually cheap but occasionally expensive. `vector::push_back` writes one element, except when
the vector is full: then it allocates a block twice as large and copies everything. Over n pushes the copies add up to
1 + 2 + 4 + … + n < 2n, so n pushes cost less than 3n steps in total: **amortized O(1)** per push. "Amortized" means
averaged over any sequence of operations, not "usually" or "on random input".

## Watch for hidden loops

A single line can hide a loop. `std::find(v.begin(), v.end(), x)`, `v.erase(v.begin())`, `v.insert(v.begin(), x)`
and `s = s + "x"` are each **O(n)**. Put one inside a loop over n items and the whole thing is O(n²), even though you
wrote only one `for`.

## Your task

`probe.hpp` (read-only) gives you a `Probe`: a read-only view of a sorted `std::vector<int>` that **counts how many
elements you read**. `p[i]` reads element i (and counts it); `p.size()` is free. The tests use that count to check
the *shape* of your algorithm, not the clock.

Implement these in `main.cpp` (keep the names and signatures):

| Function | Behavior |
|---|---|
| `int halvings(long long n)` | How many times n can be halved (integer division by 2) before it reaches 1. `halvings(16)` is 4, `halvings(1'000'000)` is 19, and anything ≤ 1 gives 0. This is ⌊log₂(n)⌋. |
| `std::size_t lower_bound_index(const Probe& sorted, int x)` | The index of the **first** element that is ≥ x, or `sorted.size()` if there is none. Must be **O(log n)**: binary search. |
| `bool has_pair_with_sum(const Probe& sorted, long long target)` | Whether two elements at **different** positions add up to `target`. Must be **O(n)**: no loop inside a loop. |
| `std::size_t count_distinct(const Probe& sorted)` | How many different values there are. The input is sorted, so equal values sit next to each other: **O(n)**. |

The **Works** tests use small inputs. The **Robust** tests probe the edges: empty input, duplicates, values that
overflow an `int` when added, and `x` beyond either end. The **Fast** tests use large inputs and check how many
elements you read: about log₂(n) for the search, and a small multiple of n for the other two.
