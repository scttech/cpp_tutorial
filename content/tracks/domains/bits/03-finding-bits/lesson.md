# Finding bits

> **Where is the lowest 1? Where is the highest?** These two questions hide behind a surprising number of everyday operations: the integer logarithm, "round up to the next power of two" when a hash table grows, picking the most urgent of 32 priority queues in one step, the length of a varint, the width of a number printed in decimal. This lesson builds each of them without a loop: a de Bruijn multiply for the lowest bit, a "smear" for the highest, and a multiply by `1233 / 4096` for the decimal logarithm.

## 1. The lowest set bit: count trailing zeros with a de Bruijn multiply

The previous lessons gave you `x & -x`: the lowest set bit on its own, a power of two `2^k`. We want **k**. A loop could shift until it finds it; a binary search could test 16, 8, 4, 2, 1 bits. The de Bruijn trick does it with one multiply and one table lookup.

A **de Bruijn sequence** B(2, 5) is a 32-bit pattern in which every 5-bit pattern appears exactly once as a window. `0x077CB531` is one:

```
0x077CB531 = 0000 0111 0111 1100 1011 0101 0011 0001
```

Multiplying it by `2^k` is a left shift by k. The **top 5 bits** of the shifted value are the window starting k bits in, and because every window is different, those 5 bits identify k:

```
k = 0:   0000 0111 0111 ...    top 5 bits 00000 =  0  -> table[ 0] =  0
k = 1:   0000 1110 1111 ...    top 5 bits 00001 =  1  -> table[ 1] =  1
k = 2:   0001 1101 1111 ...    top 5 bits 00011 =  3  -> table[ 3] =  2
k = 5:   1110 1111 1001 ...    top 5 bits 11101 = 29  -> table[29] =  5
```

The table is the inverse mapping, and it can build itself at compile time:

```cpp
for (unsigned i = 0; i < 32; ++i) t[(0x077CB531u << i) >> 27] = i;
trailing_zeros(x) = t[((x & -x) * 0x077CB531u) >> 27];      // x != 0
```

Worked example, x = 40 = `0010'1000`: `x & -x` = 8 = 2³; `0x077CB531 * 8` = `0x3BE5A988`, whose top 5 bits are `00111` = 7; and `t[7] = 3`. Three trailing zeros.

Zero has no lowest bit: `std::countr_zero(0)` is defined as 32 (the width), so handle it before the lookup.

## 2. The highest set bit: smear it right

The highest bit has no `x & -x`. Instead, copy it into every position below it, so the number becomes `0..01..1`:

```
x                0010 0100 0000 0000
x |= x >> 1      0011 0110 0000 0000
x |= x >> 2      0011 1111 1000 0000
x |= x >> 4      0011 1111 1111 1000
x |= x >> 8      0011 1111 1111 1111    (and x >> 16 for 32 bits)
```

Each step doubles the run of ones, so five steps cover 32 bits. From the smeared value everything follows:

| Want | Formula | For x = `0010'0100` (36) |
|---|---|---|
| the highest bit alone (`std::bit_floor`) | `s - (s >> 1)` | `0011'1111 - 0001'1111` = `0010'0000` = 32 |
| its index, floor(log2 x) | `trailing_zeros(bit_floor(x))` | 5 |
| bits needed (`std::bit_width`) | index + 1, or 0 for x = 0 | 6 |
| leading zeros (`std::countl_zero`) | `32 - bit_width(x)` | 26 |
| next power of two (`std::bit_ceil`) | `smear(x - 1) + 1` | `smear(35) + 1` = 63 + 1 = 64 |

**Why `x - 1` in `bit_ceil`:** an exact power of two must stay where it is. 64 smeared is 127, plus 1 is 128: wrong. 63 smeared is 63, plus 1 is 64: right. The `- 1` makes exact powers "fall below" themselves first. `bit_ceil(0)` and `bit_ceil(1)` are both 1, and the result must fit: `bit_ceil(x)` for x > 2³¹ is undefined (it would be 2³²).

The Stanford page also lists a *second* de Bruijn table that works directly on the smeared value (`smear(x) * 0x07C4ACDD`), and the classic binary search (`if (x >> 16) { n += 16; x >>= 16; } ...`). They all give the same answer.

## 3. log2 through a floating-point number

A `double` stores a number as `mantissa * 2^exponent`, and the exponent *is* floor(log2 x). C++20 `std::bit_cast` lets you read the raw bits without undefined behavior:

```cpp
const auto raw = std::bit_cast<std::uint64_t>(static_cast<double>(x));   // x > 0
const int log2 = static_cast<int>(raw >> 52) - 1023;                         // the 11-bit biased exponent
```

It works for every 32-bit value, because a `double` holds them exactly. For 64-bit values it can be wrong: `2⁶⁴ - 1` rounds up to `2⁶⁴` when converted, and the exponent is one too high. Fun, occasionally fast, and fragile: this lesson asks for the integer version.

## 4. The decimal logarithm: how many digits?

`decimal_digits(x)` is `floor(log10 x) + 1`, and `log10 x = log2 x * log10 2`. With `log10 2 ≈ 0.30103 ≈ 1233 / 4096`:

```
t = (bit_width(x) * 1233) >> 12          an estimate of the number of digits minus one; sometimes one too high
digits = t + 1 - (x < 10^t)              fix the estimate with one comparison against a table of powers of ten
```

Worked examples:

```
x = 999:   bit_width = 10, 10 * 1233 >> 12 = 3;   999 < 10^3, so subtract one   -> 3 digits
x = 1000:  bit_width = 10, t = 3;                 1000 < 1000 is false         -> 4 digits
x = 4294967295: bit_width = 32, 32 * 1233 >> 12 = 9; not < 10^9                -> 10 digits
```

Numbers with the same bit width span at most one power of ten, which is why one comparison always fixes the estimate. Zero needs its own case (one digit, `"0"`).

## Where you meet them

- **Priority bitmaps:** one bit per priority level or per non-empty queue, and the scheduler picks the most urgent with one instruction: `bit_width(ready) - 1` when higher bits are more urgent (many RTOS kernels), `countr_zero(ready)` when lower numbers are (Linux's old O(1) scheduler). Timer wheels find the next non-empty slot the same way.
- **Iterating set bits:** `for (; m != 0; m &= m - 1) visit(countr_zero(m));` visits each set bit by index: bitboard move generation, free lists in a bitmap allocator.
- **Sizing:** hash tables and ring buffers grow to `bit_ceil(n)` so they can index with `& (size - 1)`; buddy allocators and size-class allocators pick a class from `bit_width(size - 1)`.
- **Encodings:** a LEB128 varint needs `max(1, (bit_width(x) + 6) / 7)` bytes; UTF-8 length comes from the leading ones of the first byte (`countl_one`).
- **Arithmetic:** binary GCD (Stein's algorithm) removes common factors of two with `countr_zero`; big-number and floating-point code normalises with `countl_zero`.
- **Formatting:** `std::to_chars` and fast integer printers use the digit count trick to write digits right to left into the final position.

## The library version

C++20 `<bit>` has all of them, for every unsigned type, `constexpr`, and usually one instruction (`tzcnt`/`lzcnt`/`bsr` on x86, `rbit`+`clz` on ARM):

| This lesson | `<bit>` | Note |
|---|---|---|
| `trailing_zeros` | `std::countr_zero` | also `std::countr_one` |
| `leading_zeros` | `std::countl_zero` | also `std::countl_one` |
| `bit_width` | `std::bit_width` | floor(log2 x) is `std::bit_width(x) - 1` |
| `floor_pow2` | `std::bit_floor` | |
| `ceil_pow2` | `std::bit_ceil` | undefined if the result does not fit |
| `decimal_digits` | none | `std::to_chars` into a buffer, or `std::formatted_size("{}", x)` (C++20 `<format>`) |

GCC and Clang also have `__builtin_ctz` and `__builtin_clz`, which are **undefined for 0**; the `<bit>` functions are defined for 0.

## Your task

`bits.hpp` asks for the de Bruijn table (built by `make_debruijn_table`), `trailing_zeros`, `smear_right`, `floor_pow2`, `ceil_pow2`, `bit_width`, `leading_zeros` and `decimal_digits`. `main.cpp` (read-only) runs a priority scheduler, sizes a hash table and right-aligns a column of numbers.

## The tiers

- **Works**: each function against its `<bit>` counterpart (or `std::to_string(x).size()`) on every 16-bit value, every power of two and its neighbours, and random words of every width; constant expressions.
- **Robust**: every power of ten and its neighbours; the highest-bit functions with low bits set.
- **Fast**: no loops anywhere except the compile-time table builder; `trailing_zeros` uses the table and `decimal_digits` does not divide.
- **Clean**: written by hand (no `<bit>`, builtins or floating point) and the functions build on each other.
