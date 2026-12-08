# Counting bits

> **"How many 1 bits?"** is called the *population count*, and it shows up everywhere: how many bits differ between two fingerprints, how many slots of a bitmap are used, how many moves a chess piece has on a bitboard, where element *i* of a compressed array lives. CPUs have had a one-instruction answer for years, but the hand-written versions are some of the most instructive tricks in bit twiddling: a loop that runs once per set bit, a table built at compile time, and a version with no loop and no table that counts all the bits **in parallel inside one register**.

## 1. The obvious loop, and Kernighan's loop

The obvious way tests every bit: `for (; x != 0; x >>= 1) n += x & 1;`. That is up to 32 steps whatever the value.

The previous lesson showed that `x & (x - 1)` clears the lowest 1 bit. Repeating it until `x` is 0 takes **one step per 1 bit** (Brian Kernighan, *The C Programming Language*):

```
x = 1011 0110    count
x & (x - 1)      1011 0100    1
                 1011 0000    2
                 1010 0000    3
                 1000 0000    4
                 0000 0000    5    -> 5 bits
```

Good when words are sparse (a bitmap of a few ready tasks); no better than the obvious loop for dense words.

## 2. A table, built at compile time

Trade memory for time: count every byte once, store the 256 answers, and look up each byte of the word. The table builds itself from a recurrence: **the byte `i` has the bits of `i / 2` (that is `i >> 1`) plus its own lowest bit**:

```
t[0]           = 0
t[i]           = t[i / 2] + (i & 1)
t[0b1011'0110] = t[0b0101'1011] + 0 = (t[0b0010'1101] + 1) = ... = 5
```

In C++ the table is a `constexpr` function filling a `std::array`, stored in an `inline constexpr` variable. The compiler runs the loop and puts the 256 finished numbers into the program; nothing runs at start-up:

```cpp
constexpr std::array<std::uint8_t, 256> make_byte_counts() { ... }
inline constexpr std::array<std::uint8_t, 256> kByteCounts = make_byte_counts();

popcount = kByteCounts[x & 0xFF] + kByteCounts[(x >> 8) & 0xFF] + kByteCounts[(x >> 16) & 0xFF] + kByteCounts[x >> 24];
```

Four loads and three additions. The 256 bytes live in the cache when the count runs often, and cost a cache miss when it doesn't. That is why the next version usually wins.

## 3. SWAR: count in parallel inside one register

SWAR ("SIMD within a register") treats a 32-bit word as many small counters side by side. Step by step, on the byte `1011'0110` (5 ones):

**Step 1: count each pair of bits.** A 2-bit group `ab` holds `a + b` ones, and `ab - a` (as a number) is exactly that: `11 - 1 = 10` (2), `10 - 1 = 01` (1), `01 - 0 = 01`, `00 - 0 = 00`. Shifting right by 1 puts each `a` under its `b`; the mask `0x55` (`0101'0101`) keeps only those:

```
x                    10 11 01 10
(x >> 1) & 0x55      01 01 00 01    the high bit of each pair, moved down
x - that             01 10 01 01    the counts 1, 2, 1, 1
```

No pair borrows from its neighbour, because each pair's value is at least its high bit.

**Step 2: add neighbouring pairs into nibbles.** Mask out alternate pairs with `0x33` (`0011'0011`), shift the others down and add:

```
x & 0x33             0010 0001    the pairs  - 10 - 01
(x >> 2) & 0x33      0001 0001    the pairs  - 01 - 01
sum                  0011 0010    the nibble counts 3 and 2
```

A nibble holds at most 4, so 3 bits are enough and nothing spills.

**Step 3: add neighbouring nibbles into bytes.** A byte holds at most 8, which fits in a nibble, so add first and mask once:

```
x + (x >> 4)         0011 0101
& 0x0F               0000 0101    5
```

**Step 4: add the four bytes of a 32-bit word with one multiply.** Multiplying by `0x01010101` adds the word to itself shifted by 8, 16 and 24 bits, so the top byte ends up as the sum of all four bytes (at most 32, no overflow):

```
bytes                 b3        b2        b1        b0
x * 0x01010101   b3+b2+b1+b0  b2+b1+b0    b1+b0     b0
>> 24            b3+b2+b1+b0
```

That is 12 operations, no loop, no branch, no memory. For 64 bits the constants are twice as long (`0x5555555555555555`, ...) and the answer is in the top byte, `>> 56`.

## 4. Parity

Parity is whether the count is odd. XOR is addition without carries, so XOR-folding a word onto itself keeps the parity: fold 32 bits to 16, to 8, to 4:

```
x ^= x >> 16;   x ^= x >> 8;   x ^= x >> 4;     the low nibble now has the parity of the whole word
```

The last 4 bits index a 16-entry table packed into one constant: bit *i* of `0x6996` is the parity of *i*:

```
i        15 14 13 12 11 10  9  8  7  6  5  4  3  2  1  0
parity    0  1  1  0  1  0  0  1  1  0  0  1  0  1  1  0    = 0110 1001 1001 0110 = 0x6996
```

So `(0x6996 >> (x & 0xF)) & 1` is the parity. For the nibble `1011` (11): bit 11 of `0x6996` is 1, and `1011` has three 1 bits: odd.

## Where you meet them

- **Hamming distance** `popcount(a ^ b)`: error-correcting codes, perceptual image hashes (similar images differ in few bits), near-duplicate detection (SimHash), DNA sequence comparison, binary neural networks.
- **Bitmaps and sets:** the size of a set stored as bits; database bitmap indexes and Roaring bitmaps.
- **Compressed sparse arrays:** a hash array mapped trie (HAMT, used by Clojure, Scala and many persistent maps) stores a 32-bit bitmap of which children exist, and the index of child *k* is `popcount(bitmap & ((1u << k) - 1))`.
- **Chess and board games:** bitboards count pieces and moves with a popcount.
- **Parity:** the parity bit of a serial (UART) frame, RAID-5 parity, simple checksums.

## The library version

- **`std::popcount(x)`** (C++20, `<bit>`): accepts only unsigned types, is `constexpr`, and compiles to one `popcnt` (x86) or `cnt` (ARM) instruction when the target has it. Without it (plain x86-64 without `-mpopcnt` or `-march=native`), the compiler emits **this lesson's SWAR sequence** itself.
- **`std::bitset<N>::count()`** for fixed-size bitsets.
- There is no `std::parity`: write `std::popcount(x) & 1`. GCC and Clang have `__builtin_parity`.
- Compilers recognise the Kernighan loop and replace it with `popcnt` at `-O2`; the table version they leave alone.

## Your task

`bits.hpp` asks for all four counters (`popcount_loop`, the table with `make_byte_counts` and `popcount_table`, `popcount_swar32` and `popcount_swar64`), `parity` and `hamming_distance`. `main.cpp` (read-only) adds parity bits to a serial frame and compares image fingerprints.

## The tiers

- **Works**: every counter against `std::popcount` on every 16-bit value placed low, high and both, plus thousands of random 32- and 64-bit words; the table entry by entry; parity and Hamming distance; all usable in constant expressions.
- **Robust**: single bits and single holes in every position, dense words whose byte sums must not overflow, parity of the high half.
- **Fast**: the table, SWAR, parity and Hamming functions have no loops or branches, and the table is built at compile time.
- **Clean**: written by hand (no `<bit>`, `<bitset>` or builtins), and `hamming_distance` reuses a counter.
