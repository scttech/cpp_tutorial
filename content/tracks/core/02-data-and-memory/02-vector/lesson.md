# `std::vector`

`std::vector<T>` is the container you will reach for first: a **resizable array**. It owns its elements, stores them
contiguously on the heap, grows as you add to it, and cleans up after itself.

```cpp
#include <vector>
std::vector<int> v;          // empty
v.push_back(10);             // {10}
v.push_back(20);             // {10, 20}
v.size();                    // 2
v[1];                        // 20  : unchecked, like a C array
v.at(1);                     // 20  : checked (throws std::out_of_range)
for (int x : v) { ... }      // range-for
```

## Two more things to know

- **`vector<bool>` is not a normal vector.** It packs bits and hands out proxy objects instead of real
  references. Prefer `vector<char>` or `std::bitset` when you need booleans.
- **`v[i]` vs `v.at(i)`**: `[]` is as unchecked as a C array (undefined behavior out of range); `at()` checks and
  throws. Use `[]` in hot loops where the index is known good and `at()` when it is not.

## How this lesson works

You will write five small functions, **one step at a time**. Each step teaches one idea and then asks for one function,
which lives in its **own file** (`encode.cpp`, `decode.cpp`, …): the editor shows only the file or files of the step you
are on. Open the steps in any order; the first one you have not finished is opened for you.

**Run Tests** checks everything, but the results lead with the step you are on, so a function you have not reached yet
(it still returns a placeholder) never gets in the way. `rle.hpp` (read-only) declares all five functions and defines
`Run { int value; int count; }`; `main.cpp` (read-only) is a small demo you can run first: it shows how the capacity
grows.

<!-- step: encode -->

## Run-length encoding

Your exercise is a tiny compressor: `{5, 5, 5, 2, 2, 9}` becomes the runs `{5 x3, 2 x2, 9 x1}`. Walk the input once:
if the last run already has this value, bump its count; otherwise start a new run.

### Your task

Implement in `encode.cpp`:

| Function | Behavior |
|---|---|
| `std::vector<Run> encode(const std::vector<int>&)` | Run-length encode. Only *adjacent* equal values merge. |

<!-- step: decode -->

## Size vs capacity

- **size** is how many elements the vector holds.
- **capacity** is how many it can hold before it must allocate a bigger block.

When `push_back` finds the block full, the vector allocates a larger one (typically double), **moves every element
across**, and frees the old block. That is why `push_back` is *amortized* constant time, and also why a loop that
pushes 1000 elements causes about 10 allocations. If you know the final size, tell the vector up front with
`v.reserve(1000)`: one allocation, no growth later.

`decode` is the inverse of `encode`, and you can work out the final size before you build it.

### Your task

Implement in `decode.cpp`:

| Function | Behavior |
|---|---|
| `std::vector<int> decode(const std::vector<Run>&)` | The inverse. A run whose count is zero or negative contributes nothing. |

**Fast tier:** `decode` must build its result with a **single heap allocation**. The tests count allocations, so the
tier is about knowing what the vector does for you.

<!-- step: squares -->

## Widen before you multiply

The squares of `0..n-1` get big quickly. `i * i` is computed in `int` *before* it is widened to `long long`, so it
overflows (undefined behavior) for large `i`. Convert one operand first: `static_cast<long long>(i) * i`. You also know
the final size up front, so `reserve` it.

### Your task

Implement in `squares.cpp`:

| Function | Behavior |
|---|---|
| `std::vector<long long> squares(int n)` | `0, 1, 4, ...` for `0..n-1`; empty if `n <= 0`. Watch for overflow. |

**Fast tier:** `squares` must build its result with a **single heap allocation**.

<!-- step: make-buffer -->

## `reserve` is not `resize`

```cpp
std::vector<int> v;
v.reserve(1000);   // capacity >= 1000, size still 0: one allocation, no growth later
v.resize(1000);    // size == 1000: creates 1000 elements (zeros)  <-- a different thing!
```

`reserve` never changes what the vector *contains*; `resize` does. Mixing them up is a very common bug.

### Your task

Implement in `make_buffer.cpp`:

| Function | Behavior |
|---|---|
| `std::vector<int> make_buffer(std::size_t n)` | An *empty* vector with capacity for at least `n`. |

<!-- step: remove-evens -->

## Iterators and invalidation

An iterator (or a pointer or a reference) into a vector points at a *spot in its block*. If the block moves, or an
element is erased, those spots can go stale:

- **Growing past the capacity** reallocates: every iterator, pointer and reference into the vector is now **dangling**.
- **Erasing** an element invalidates iterators at and after it.

So this is a bug:

```cpp
for (auto it = v.begin(); it != v.end(); ++it) {
    if (*it % 2 == 0) v.erase(it);   // `it` is invalid afterwards; ++it is undefined behavior
}
```

The idiom that works is *erase-remove*: `std::remove_if` shuffles the elements you keep to the front, then one
`erase` cuts off the tail. C++20 wraps both in one call: `std::erase_if(v, predicate)`.

### Your task

Implement in `remove_evens.cpp`:

| Function | Behavior |
|---|---|
| `void remove_evens(std::vector<int>& v)` | Remove the even numbers in place, keeping the order of the rest. |

**Fast tier:** `remove_evens` must not allocate at all.
