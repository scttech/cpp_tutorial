# Words as tiny vectors (SWAR)

> **A 64-bit register is eight bytes side by side.** One subtraction subtracts from all eight at once, as long as you stop the borrows from leaking between them, or use the leak as a signal. That is SWAR, "SIMD within a register", and it is how C libraries found the end of a string or a byte in a buffer eight bytes at a time for decades before SSE and NEON took over (and it is still the fallback on CPUs without them, and in `constexpr` code). This lesson builds the classic "does this word contain a zero byte?" test and its relatives, uses them to search a string a word at a time, and ends with two bit tricks for walking combinations and subsets.

Byte *i* of a word is `(v >> (8 * i)) & 0xFF`, so byte 0 is the lowest. Three constants repeat a byte across the word: `kOnes = 0x0101...01`, `kHighs = 0x8080...80`, `kLows7 = 0x7F7F...7F`. Multiplying a byte by `kOnes` copies it into all eight positions: `0x2C * kOnes = 0x2C2C2C2C2C2C2C2C`.

## 1. Does a word contain a zero byte?

```
has_zero_byte(v) = ((v - kOnes) & ~v & kHighs) != 0
```

**Why it works.** Subtract 1 from every byte. A zero byte has to borrow, so it becomes `0xFF` and its high bit turns on. A byte from 1 to `0x80` cannot borrow and ends up with its high bit off... unless it was `0x81` or above, whose high bit was on already; `& ~v` throws those away. `& kHighs` keeps only the high bits.

Worked example with four bytes, v = `0x41004243` (the bytes `43 42 00 41`, one of them zero):

```
v                  41 00 42 43
v - 0x01010101     3F FF 41 42      the zero byte borrowed: FF
~v                 BE FF BD BC
AND                3E FF 01 00
& 0x80808080       00 80 00 00      a flag in byte 2, the zero byte
```

**The borrow trap.** The borrow out of a zero byte also takes 1 from the byte **above** it. If that byte is `0x01`, it becomes `0xFF` too and gets flagged although it is not zero:

```
v                  01 00            byte 1 is 0x01, byte 0 is zero
v - 0x0101         FF FF            byte 0 borrowed from byte 1
& ~v & 0x8080      80 80            byte 1 is flagged too: a false alarm
```

The answer to "is there a zero byte?" is still right, and so is the **lowest** flag (no borrow ever travels downwards). So `countr_zero(mask) / 8` finds the first zero byte exactly, which is all a string search needs. For an exact mask of every zero byte, avoid borrows altogether:

```
zero_bytes(v) = ~(((v & kLows7) + kLows7) | v | kLows7)
```

`(x & 0x7F) + 0x7F` sets the high bit of a byte exactly when its low 7 bits are not all zero, and it can never carry out of the byte (at most `0x7F + 0x7F = 0xFE`). OR-ing in `v` adds the byte's own high bit, OR-ing `kLows7` fills the rest, and `~` leaves `0x80` in exactly the zero bytes. On the example above: `01 00 & 7F 7F = 01 00`, `+ 7F 7F = 80 7F`, `| v = 81 7F`, `| 7F 7F = FF 7F`, `~ = 00 80`: only byte 0.

## 2. Relatives: a given byte, a small byte, how many

- **Is byte b anywhere in v?** XOR turns every matching byte into zero: `has_zero_byte(v ^ (kOnes * b))`.
- **How many?** `std::popcount(zero_bytes(v ^ (kOnes * b)))`, using the exact mask (the fast one could over-count).
- **Is any byte less than n** (for n up to 128)? `((v - kOnes * n) & ~v & kHighs) != 0`. A byte smaller than n borrows when n is subtracted; `& ~v` again ignores bytes of `0x80` and up. With n = `0x20` that is "does this word contain a control character?", a check every JSON and HTTP parser makes.
- **Is everything ASCII?** `(v & kHighs) == 0`.

## 3. Searching a string a word at a time

```cpp
for (; i + 8 <= s.size(); i += 8) {                        // whole words
    const int k = first_zero_byte(load_le64(s.data() + i) ^ pattern);
    if (k < 8) return i + k;
}
for (; i < s.size(); ++i) if (s[i] == c) return i;          // the last 0 to 7 bytes, one at a time
```

Two details make it correct C++:

- **Loading 8 bytes.** `*reinterpret_cast<const std::uint64_t*>(p)` is undefined behavior (it breaks the strict aliasing rule and may be misaligned). Build the value from bytes: `v = (v << 8) | static_cast<unsigned char>(p[i])` for i from 7 down to 0. That defines byte 0 as `p[0]` on every machine, and GCC and Clang compile the loop to a single 8-byte load on little-endian CPUs. (`std::memcpy` into a `std::uint64_t` works too, but then byte 0 is `p[0]` only on little-endian machines.)
- **Never read past the end.** The word loop stops while at least 8 bytes remain; the tail is checked byte by byte. C libraries *do* read past the end, safely, because they align their loads so that a word never crosses into another memory page. That reasoning is outside what C++ allows, so portable code doesn't.

## 4. Walking combinations and subsets with bits

**All k-element subsets in increasing order (Gosper's hack).** A number with k bits set is a choice of k items out of 32. The next larger number with the same number of bits moves the lowest block of ones one step up and pushes the rest of that block back down to the bottom:

```cpp
t = v | (v - 1);                                                  // fill v's trailing zeros
next = (t + 1) | (((~t & -~t) - 1) >> (countr_zero(v) + 1));
```

Worked example, v = `0010110` (22, three bits):

```
v | (v - 1)          0010111      t: trailing zero filled
t + 1                0011000      the carry moves the lowest block of ones up one place
~t & -~t             0001000      the lowest 0 of t
... - 1              0000111
>> (ctz(v) + 1)      0000001      the leftover ones of the block, moved to the bottom
OR                   0011001      25: the next number with three bits set
```

**All subsets of a mask, from the mask down to the empty set:** `s = (s - 1) & mask`. Subtracting 1 flips the lowest set bit and every bit below it; `& mask` throws away the bits that are not in the mask. For mask `101`: `101`, `100`, `001`, `000`. Bitmask dynamic programming (the travelling salesman over subsets, set cover) loops over the subsets of every subset this way, in O(3ⁿ) total.

## Where you meet them

- **C library string functions:** `strlen`, `memchr` and `strchr` in glibc, musl and the BSDs used exactly `has_zero_byte`; today they use SSE2/AVX2/NEON, whose byte compares and `movemask` are the vector version of the same idea.
- **Parsers:** simdjson, simdutf and fast CSV/HTTP parsers look for quotes, delimiters, control characters and non-ASCII bytes many bytes at a time.
- **Hash tables:** SwissTable (`absl::flat_hash_map`) keeps one byte of metadata per slot and checks a group of slots for a matching byte in one step: `has_byte` with SSE or, on platforms without it, this exact SWAR code.
- **Combinatorics:** Gosper's hack for brute-force search over k-subsets; subset enumeration for bitmask DP.

## The library version

| This lesson | Standard library | Note |
|---|---|---|
| `find_byte` | `std::string_view::find`, `std::memchr`, `std::ranges::find` | vectorised in practice; use them in real code |
| `has_zero_byte`, `has_byte`, `has_less` | none | C++26 `std::simd` (from the Parallelism TS's `std::experimental::simd`) works on wider vectors |
| `load_le64` | `std::memcpy` plus `std::byteswap` on big-endian; `std::bit_cast` from `std::array<std::byte, 8>` | never `reinterpret_cast` |
| `next_bit_permutation` | `std::next_permutation` on a sorted range of 0s and 1s | same order, much slower |
| `first_zero_byte` | built on `std::countr_zero` | |

## Your task

`bits.hpp` asks for `has_zero_byte`, the exact `zero_bytes`, `has_byte`, `count_byte`, `first_zero_byte`, `has_less`, `load_le64`, `find_byte`, `next_bit_permutation` and `next_subset`. This lesson uses `<bit>` freely: the standard library has `std::popcount` and `std::countr_zero`, but not the SWAR part. `main.cpp` (read-only) scans a CSV line and enumerates teams and permission subsets.

## The tiers

- **Works**: each word function against a byte-by-byte model on words full of the bytes that break naive versions (`0x00`, `0x01`, `0x7F`, `0x80`, `0xFF`); `find_byte` against `std::string_view::find` for every length up to 80; all 3-of-8 combinations in order; all subsets of several masks; constant expressions.
- **Robust**: high bytes, a match in the last full word or the tail, `'\0'` and bytes above `0x7F`, no reads past the end of the view, all 496 two-of-32 combinations.
- **Fast**: the word functions have no loops or branches; `find_byte` loads whole words and tests them with a word function.
- **Clean**: no `reinterpret_cast`, unions, `memchr` or string search, and the byte functions reuse the zero-byte tests.
