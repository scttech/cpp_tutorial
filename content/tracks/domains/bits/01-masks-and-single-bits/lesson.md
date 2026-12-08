# Masks and single bits

> **You're writing the low-level layer** of something that packs information into bits: file permissions, feature flags, a hardware register, an allocator's free list. Every hack in this module is built from a handful of one-line formulas: make a mask, combine it with `&`, `|` or `^`, and use the carry of `+1` or the borrow of `-1` to find the lowest bit. This lesson works through each formula bit by bit, says where you meet it, and names the standard library function that does the same job.

The examples use 8 bits so they fit on a line; the code uses `std::uint32_t`. Bit *k* counts from 0 at the right. **Always do bit work on unsigned types**: signed shifts and overflow have undefined or surprising cases, and unsigned arithmetic wraps by definition.

## 1. Set, clear, toggle and test one bit

Every single-bit operation starts with the same mask, `1u << k`: a single 1 in position *k*.

| Operation | Formula | Why it works |
|---|---|---|
| set bit k | `x \| (1u << k)` | OR with 1 forces a 1; OR with 0 changes nothing |
| clear bit k | `x & ~(1u << k)` | `~` makes a mask with a single **0**; AND with 0 forces a 0 |
| toggle bit k | `x ^ (1u << k)` | XOR with 1 flips; XOR with 0 changes nothing |
| test bit k | `(x >> k) & 1u` | move bit k to position 0, then keep only it |

Worked example, x = `0100'1010`, k = 3:

```
x            0100 1010
1u << 3      0000 1000
x | m        0100 1010    bit 3 was already 1: no change
~m           1111 0111
x & ~m       0100 0010    bit 3 cleared
x ^ m        0100 0010    bit 3 flipped (1 -> 0)
x >> 3       0000 1001
     & 1     0000 0001    -> true
```

**Where you meet it:** permission bits (`chmod u+x` sets bit 6), feature and option flags (`O_CREAT | O_TRUNC`), status bits in hardware registers, a `std::vector<bool>` or bitmap of "is slot i free?".

**Library:** `std::bitset<N>` has `set(k)`, `reset(k)`, `flip(k)` and `test(k)` (and checks `k` with an exception); for flags, an `enum class` with overloaded `|` and `&` keeps the types apart. Under the hood all of them compile to exactly these formulas.

## 2. Set or clear without a branch

`if (value) x = set_bit(x, k); else x = clear_bit(x, k);` is a branch. When `value` is unpredictable, a branch the CPU guesses wrong costs 10 to 20 cycles. The branch-free version:

```cpp
all = 0u - value;               // value == 1 -> 1111...1111,  value == 0 -> 0000...0000
x ^ ((all ^ x) & (1u << k))
```

Worked example, x = `0100'1010`, k = 0, value = true:

```
all              1111 1111
all ^ x          1011 0101    a 1 wherever x differs from what we want
& (1u << 0)      0000 0001    ...but only at bit k
x ^ that         0100 1011    flip exactly the bit that differs
```

If bit k already has the right value, `all ^ x` has a 0 there and nothing flips.

**Merging two words by a mask** is the same idea for many bits at once: take b's bits where `mask` is 1 and a's bits elsewhere. The obvious `(a & ~mask) | (b & mask)` takes four operations; this takes three:

```
a ^ ((a ^ b) & mask)
```

`a ^ b` marks the bits where a and b differ, `& mask` keeps only those you want from b, and XOR flips exactly those bits of a.

**Where you meet it:** writing a field into a register value, copying the group bits of one permission set into another, constant-time code (cryptography must not branch on secret data).

## 3. A mask of the lowest n bits

`(1u << n) - 1` is the classic formula: `1u << 4` is `0001'0000`, minus 1 is `0000'1111`. It breaks at **n = 32**: shifting a 32-bit value by 32 is **undefined behavior**, not 0 (x86 masks the count to 5 bits, so it actually gives `1 << 0`, and `low_mask(32)` would be 0). Two safe ways:

```cpp
static_cast<std::uint32_t>((std::uint64_t{1} << n) - 1)   // shift a wider one: 1 << 32 fits in 64 bits
~0u >> (32 - n)                                           // shift all ones right instead; but now n == 0 is the bad case
```

## 4. The lowest set bit, and the lowest clear bit

Adding or subtracting 1 changes a number from the right: the **borrow** of `x - 1` turns the lowest 1 into a 0 and the zeros below it into ones, and the **carry** of `x + 1` does the opposite to the lowest 0. Every formula here combines `x` with its neighbour.

Worked example, x = 12 = `0000'1100`:

```
x                 0000 1100
x - 1             0000 1011    the lowest 1 became 0, the zeros below became 1s
x & (x - 1)       0000 1000    clear the lowest set bit
-x = ~x + 1       1111 0100    two's complement: invert, then add 1
x & -x            0000 0100    isolate the lowest set bit
```

`-x` agrees with `x` only at the lowest set bit: below it both are 0, above it `-x` is the inverse of `x`. (On an unsigned type write `0u - x`: it is the same bits, and some compilers warn about a unary minus on an unsigned value.)

The mirror images use `x + 1`. Worked example, x = 11 = `0000'1011`:

```
x                 0000 1011
x + 1             0000 1100    the lowest 0 became 1, the ones below became 0s
x | (x + 1)       0000 1111    set the lowest clear bit
~x & (x + 1)      0000 0100    isolate the lowest clear bit
```

**A power of two** has exactly one bit set, so clearing it leaves 0: `x != 0 && (x & (x - 1)) == 0`. Without the `x != 0` test, 0 would count as a power of two.

**Where you meet it:** `x & (x - 1)` in a loop counts the set bits (one step per bit, Kernighan's method, see the next lesson); `x & -x` walks a bitmap of free slots or ready tasks, and is the heart of the Fenwick tree (binary indexed tree), where `i += i & -i` jumps to the next node; the power-of-two test guards hash tables and ring buffers that use `& (size - 1)` instead of `% size`.

**Library (C++20 `<bit>`):** `std::has_single_bit(x)` is the power-of-two test. There is no function for "isolate the lowest bit", but `std::countr_zero(x)` tells you *where* it is (lesson 3).

## 5. Aligning to a power of two

Memory allocators, file formats and GPUs want things to start at a multiple of 4, 8, 16 or 4096. For a power of two `a`, the multiples of `a` are exactly the numbers whose low `log2(a)` bits are 0, and `a - 1` is a mask of those bits:

```
a = 8            0000 1000
a - 1            0000 0111    the bits that must be 0
~(a - 1)         1111 1000

x = 13           0000 1101
align_down       0000 1000    x & ~(a - 1) = 8
align_up         x + 7 = 20 = 0001 0100, & ~(a - 1) = 0001 0000 = 16
is_aligned       x & (a - 1) = 0000 0101, not 0 -> no
```

Adding `a - 1` before rounding down moves every value that is not already a multiple past the next multiple, and leaves an exact multiple where it is (16 + 7 = 23 rounds down to 16).

**Where you meet it:** bump and arena allocators, `alignas`, page sizes (4096), DMA buffers, binary file formats that pad records.

**Library:** `std::align` (`<memory>`) aligns a pointer inside a buffer and updates the remaining space; C++26 adds `std::is_sufficiently_aligned`. For integer sizes you write the formula yourself.

## Your task

`bits.hpp` has fifteen one-line functions to fill in: the four single-bit operations, `assign_bit` and `merge_bits` without branches, `low_mask` that works for n = 32, the four lowest-bit tricks, `is_power_of_two`, and the three alignment functions. `main.cpp` (read-only) uses them on Unix file permissions and a tiny bump allocator.

## The tiers

- **Works**: every function against `std::bitset`, `std::has_single_bit`, `std::countr_zero` or a bit-by-bit model, on every 16-bit value and thousands of 32-bit ones; all usable in constant expressions.
- **Robust**: bit 31, values at the top of the range, alignment 1 and 2³¹, and the lowest-bit tricks driving real loops (counting bits, walking a bitmap).
- **Fast**: every function is branch-free and loop-free.
- **Clean**: written by hand (no `<bit>`, `<bitset>` or compiler builtins), everything `constexpr`, no macros.
