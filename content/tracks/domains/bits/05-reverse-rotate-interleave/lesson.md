# Reverse, rotate, interleave

> **Moving bits to other positions** is the job of the last family of classic hacks. Reversing the bits of a word looks like it needs a 32-step loop; it takes five steps. Swapping the bytes of a word is how every network protocol and file format crosses between big-endian and little-endian machines. Interleaving the bits of two coordinates gives a *Morton code*, the backbone of quadtrees, geohashes and GPU texture layouts. And the *Gray code* numbers positions so that neighbours differ in a single bit. All of them use one idea: **swap or move groups of bits in parallel with a mask, a shift and an OR, doubling the group size each step.** This lesson uses C++23, because that is where `std::byteswap` arrived.

## 1. Reversing bits in log₂(32) = 5 steps

The loop moves one bit at a time: 32 iterations. The parallel version swaps **neighbouring bits**, then **neighbouring pairs**, then **nibbles**, then **bytes**, then **halves**. Each step is "shift the odd groups down, the even groups up":

```
x = ((x >> 1) & 0x55555555) | ((x & 0x55555555) << 1);   // swap neighbouring bits
x = ((x >> 2) & 0x33333333) | ((x & 0x33333333) << 2);   // swap pairs
x = ((x >> 4) & 0x0F0F0F0F) | ((x & 0x0F0F0F0F) << 4);   // swap nibbles
x = ((x >> 8) & 0x00FF00FF) | ((x & 0x00FF00FF) << 8);   // swap bytes
x = (x >> 16) | (x << 16);                                // swap halves
```

Worked example on one byte (three steps instead of five), x = `1101'0010`:

```
groups of 1:    1 1 | 0 1 | 0 0 | 1 0    swap each neighbouring pair of bits
                1110 0001
groups of 2:    11 10 | 00 01            swap each neighbouring pair of pairs
                1011 0100
groups of 4:    1011 | 0100              swap the nibbles
                0100 1011    = 0x4B, the mirror image of 1101 0010
```

**Library:** there is no `std::reverse_bits`. Clang has `__builtin_bitreverse32`, ARM has a one-instruction `rbit`, x86 has nothing (compilers emit exactly these steps). The Stanford page also has a 3-operation version for a single byte that uses a 64-bit multiply and a modulus: fun to decode, slower than a 256-entry table in practice.

**Where you meet it:** the bit-reversal permutation of the radix-2 FFT, *reflected* CRCs (the CRC-32 used by Ethernet, ZIP and PNG processes bits LSB-first), reading bitstreams that are packed least-significant-bit first.

## 2. Rotation

A rotation is a shift where the bits that fall off one end come back at the other:

```
rotl(x, s) = (x << s) | (x >> (32 - s))
```

Worked example in 8 bits, rotl(`1001'0110`, 3):

```
x << 3          1011 0000    the top 3 bits (100) fell off
x >> (8 - 3)    0000 0100    ...and come back at the bottom
OR              1011 0100
```

**The trap is s = 0**: then `x >> 32` is a shift by the full width, which is undefined behavior. On x86 the hardware masks the count, so the bug hides and the result even looks right. Mask the second count too: `x >> ((32 - s) & 31)`. Take the count modulo 32 first (`s = n & 31`), which also makes negative counts rotate the other way, exactly like `std::rotl`. Compilers recognise this pattern and emit one `rol` / `ror` instruction.

**Library:** `std::rotl(x, n)` and `std::rotr(x, n)` (C++20, `<bit>`): `constexpr`, any count, any unsigned type.

**Where you meet it:** hash functions (MurmurHash, xxHash, SipHash), ciphers (ChaCha20's quarter round rotates by 16, 12, 8 and 7), random number generators (xoshiro, PCG), circular buffers of flags.

## 3. Byte swapping and endianness

A 32-bit value is stored as four bytes, and machines disagree on the order. **Big-endian** stores the most significant byte first (network byte order, PNG, Java class files); **little-endian** stores the least significant byte first (x86, ARM in practice, WebAssembly). Reading big-endian data on a little-endian CPU gives the bytes reversed:

```
on the wire:            0A 00 00 01      (10.0.0.1, big-endian)
read as a uint32 (LE):  0x0100000A
byte_swap32:            0x0A000001       = 10.0.0.1
```

```cpp
(x >> 24) | ((x >> 8) & 0x0000FF00) | ((x << 8) & 0x00FF0000) | (x << 24)
```

For 64 bits, use the reversal idea one level up: swap bytes, then 16-bit halves, then 32-bit halves (three steps instead of eight shifts).

**Library:** `std::byteswap(x)` (C++23, `<bit>`), one `bswap` instruction. `std::endian::native == std::endian::little` (C++20) tells you whether you need it. POSIX has `htonl` / `ntohl` / `htobe64`. The cleanest portable code never swaps at all: assemble the value from bytes, `(b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]`, which is correct on any machine and which compilers turn into a load plus `bswap`.

## 4. Interleaving bits: Morton codes (Z-order)

Interleave the bits of x and y, x in the even positions and y in the odd ones:

```
x = 5 = 101,  y = 3 = 011          ->   y2 x2 y1 x1 y0 x0  =  0 1 1 0 1 1  =  27
```

Numbering a grid this way walks it in a recursive "Z": every 2×2 block, then every 4×4 block of blocks, is a contiguous range. Cells that are close in 2D get close numbers, which is why quadtrees, spatial databases and GPUs use it:

```
        x=0  x=1  x=2  x=3
y=0       0    1    4    5
y=1       2    3    6    7
y=2       8    9   12   13
y=3      10   11   14   15
```

The building block is **spreading** a number's bits apart (put a 0 between every two bits). Worked example on 8 bits `abcd efgh` into 16: move the upper half of each group up by half its size, doubling the gaps each time:

```
x                          0000 0000 abcd efgh
(x | x << 4) & 0x0F0F      0000 abcd 0000 efgh
(x | x << 2) & 0x3333      00ab 00cd 00ef 00gh
(x | x << 1) & 0x5555      0a0b 0c0d 0e0f 0g0h
```

Then `morton(x, y) = spread(x) | (spread(y) << 1)`. Decoding **compacts** with the same steps in reverse: keep the even bits (`& 0x5555...`), then `(x | x >> 1) & 0x3333`, `(x | x >> 2) & 0x0F0F`, and so on.

**Library:** nothing in the standard. x86 BMI2 has `_pdep_u32(x, 0x55555555)` (spread) and `_pext_u32(code, 0x55555555)` (compact) as single instructions: fast on Intel, but microcoded and slow on AMD before Zen 3.

**Where you meet it:** quadtrees and octrees, geohashes (the interleaved bits of latitude and longitude), spatial indexes in databases, texture swizzling on GPUs, cache-friendly matrix layouts.

## 5. Gray code

In binary, going from 3 (`011`) to 4 (`100`) flips three bits at once. A sensor that reads mid-step might see any mix, like `111` = 7. The **reflected binary Gray code** numbers positions so that neighbours differ in **exactly one bit**:

```
n       0    1    2    3    4    5    6    7
binary 000  001  010  011  100  101  110  111
gray   000  001  011  010  110  111  101  100        gray = n ^ (n >> 1)
```

Decoding is a *prefix XOR*: bit i of n is the XOR of Gray bits i and above. Instead of a loop, double the span each step, like the parity fold:

```
g ^= g >> 1;  g ^= g >> 2;  g ^= g >> 4;  g ^= g >> 8;  g ^= g >> 16;
```

Worked example, g = `110` (Gray for 4): `110 ^ 011 = 101`, then `^ (101 >> 2) = 101 ^ 001 = 100` = 4.

**Library:** nothing in the standard.

**Where you meet it:** rotary and linear position encoders, Karnaugh maps, the read and write pointers of asynchronous FIFOs that cross clock domains in hardware (only one bit changes, so a pointer sampled mid-change is off by at most one).

## Your task

`bits.hpp` asks for `reverse_bits`, `rotate_left`, `rotate_right`, `byte_swap32`, `byte_swap64`, `spread_bits`, `compact_bits`, `morton_encode`, `morton_x`, `morton_y`, `to_gray` and `from_gray`, all without loops. `main.cpp` (read-only) decodes a network address, numbers a grid in Z-order, decodes a rotary encoder and mixes a hash.

## The tiers

- **Works**: against a bit-by-bit model, `std::rotl` / `std::rotr` for every count from -64 to 64, `std::byteswap` (C++23), every 16-bit value for spread/compact, random Morton round trips, and every Gray neighbour pair up to 70,000; constant expressions.
- **Robust**: rotation counts of 0, ±32, multiples of 32 and `INT_MIN`; no undefined shift for any count (checked by evaluating at compile time, where undefined behavior is not allowed); round trips; grid corners; the top of the Gray range.
- **Fast**: no loops or branches in any function.
- **Clean**: written by hand (no `<bit>`, builtins or intrinsics); the Morton functions reuse spread and compact.
