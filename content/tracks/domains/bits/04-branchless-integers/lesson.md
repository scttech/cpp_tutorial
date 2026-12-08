# Branch-free integer tricks

> **A branch is a guess.** A modern CPU predicts which way every `if` goes and runs ahead; a wrong guess throws away 10 to 20 cycles of work. When the data is random (sorting, compression, image filters), a branch can cost more than the arithmetic it guards. And in **cryptography** a branch on a secret is a leak: an attacker who times your code learns which way it went. This lesson builds the classic branch-free versions of sign, abs, min, max, conditional negate and sign extension, plus two tricks for doing arithmetic that would overflow without overflowing. Everything runs under UndefinedBehaviorSanitizer, because these tricks live right next to undefined behavior.

## 1. The sign mask

Every trick here starts from one value: **a mask that is all ones when x is negative and all zeros otherwise**. Shifting a signed number right copies its sign bit in from the left (an *arithmetic* shift, guaranteed since C++20; before that it was implementation-defined but universal):

```
x        = -6    1111 1010
x >> 31          1111 1111    all ones (-1)
x        =  6    0000 0110
x >> 31          0000 0000    zero
```

A comparison gives the same mask another way: `-(x < 0)` is `-1` (all ones) or `0`. `(x > 0) - (x < 0)` is the **sign**: -1, 0 or +1, with no branch (each comparison compiles to a `setcc` instruction).

## 2. Absolute value: XOR with the mask, then subtract it

In two's complement, `-x = ~x + 1`, and `~x = x ^ all-ones`. So with `mask = x >> 31`:

```
(x ^ mask) - mask      mask == 0:     (x ^ 0) - 0  = x
                       mask == -1:    (x ^ -1) + 1 = ~x + 1 = -x
```

Worked example, x = -6 in 8 bits:

```
x                1111 1010
mask             1111 1111
x ^ mask         0000 0101    5
- mask           0000 0110    5 - (-1) = 6
```

**The INT_MIN trap:** `-INT_MIN` does not exist in an `int32_t` (the range is -2147483648 to 2147483647), so `std::abs(INT_MIN)` and `x < 0 ? -x : x` are **undefined behavior**. Do the arithmetic in `std::uint32_t`, where it wraps by definition, and return an unsigned magnitude: `magnitude(INT_MIN)` is 2147483648, which fits. The same formula with a mask built from a `bool` is a **conditional negate**: `mask = -negate`, then `(x ^ mask) - mask`.

## 3. Min and max: select with a mask

```
min(a, b) = b ^ ((a ^ b) & -(a < b))
max(a, b) = a ^ ((a ^ b) & -(a < b))
```

If `a < b`, the mask is all ones, `(a ^ b) & mask` is `a ^ b`, and `b ^ (a ^ b)` is `a`. Otherwise the AND gives 0 and the result is `b`. Worked example, a = 3, b = 7:

```
a ^ b            0000 0100
-(a < b)         1111 1111
AND              0000 0100
b ^ that         0000 0011    = 3 = a, the minimum
```

The Stanford page also gives `b + ((a - b) & ((a - b) >> 31))`, which is shorter but computes `a - b`: undefined for far-apart values like `INT_MIN - 1`. Use the XOR version.

**Opposite signs** is the same idea on the sign bits: `(a ^ b) < 0`, because the sign bit of `a ^ b` is set exactly when the sign bits differ.

## 4. Sign extension: reading a narrow signed field

Sensors, file formats and instruction encodings pack small signed numbers into a few bits: a 12-bit accelerometer sample, a 4-bit offset. To use one, widen it to 32 bits so that its top bit becomes the sign. With `m = 1 << (width - 1)` (the field's sign bit):

```
field = v & (2m - 1)       keep only the field
result = (field ^ m) - m
```

Worked example, the 4-bit field `1110` (which means -2):

```
field            0000 1110    14
m                0000 1000     8
field ^ m        0000 0110     6    flip the sign bit
- m              1111 1110    -2    subtract its weight
```

For a positive field (`0110` = 6): `0110 ^ 1000 = 1110` (14), minus 8 is 6. Flipping the sign bit adds or removes 8; subtracting 8 then either undoes it or turns +8 into -8, which is exactly two's complement. (C++ also lets a struct with a signed bit-field do it, `struct { std::int32_t x : 12; }`, and since C++20 `static_cast<std::int32_t>(v << 20) >> 20` is fully defined too.)

## 5. Arithmetic that would overflow

**Average without overflow.** `(a + b) / 2` is wrong when `a + b` does not fit. Split the sum into the bits a and b share and the bits where they differ:

```
a + b = 2 * (a & b) + (a ^ b)          a shared bit counts twice, a differing bit once
(a + b) / 2 = (a & b) + ((a ^ b) >> 1)    never larger than max(a, b)
```

Worked example in 8 bits, a = 200, b = 100 (the sum 300 does not fit in a byte):

```
a & b            1100 1000 & 0110 0100 = 0100 0000 = 64
a ^ b            1010 1100 = 172,  >> 1 = 86
64 + 86          = 150
```

**Overflow detection.** `if (a + b < a)` after the fact does not work for signed types: the overflow is already undefined, and the optimizer may delete the check. Add in unsigned arithmetic (defined), convert back (defined since C++20), and look at the signs: two numbers of the same sign overflowed exactly when the sum has the other sign:

```cpp
const auto sum = static_cast<std::int32_t>(static_cast<std::uint32_t>(a) + static_cast<std::uint32_t>(b));
overflowed = ((sum ^ a) & (sum ^ b)) < 0;        // the sum differs in sign from BOTH inputs
```

## 6. XOR swap, and why not to use it

```cpp
a ^= b;  b ^= a;  a ^= b;     // swaps a and b without a temporary
```

It works because XOR is its own inverse, and it is a classic interview question. In real code it is **slower** (three dependent operations; `std::swap` compiles to two register renames) and **wrong when a and b are the same object**: `a ^= a` makes it 0, and the value is lost. Use `std::swap`.

## Is branch-free actually faster?

Often not, and you should measure. Compilers already turn `x < y ? x : y` into a branch-free `cmov` (x86) or `csel` (ARM) when they think it pays, and a well-predicted branch is nearly free. Branch-free code wins when the data is unpredictable, inside vectorised loops (SIMD has no branches, only masks: exactly these tricks), and in **constant-time** code where timing must not depend on secrets (comparisons of passwords and MACs, crypto libraries).

## The library version

| This lesson | Standard library | Note |
|---|---|---|
| `sign` | none for integers | `std::signbit` is for floating point |
| `magnitude` | `std::abs` | undefined for `INT_MIN` |
| `min_of`, `max_of` | `std::min`, `std::max`, `std::clamp` | return references; compilers emit `cmov` |
| `average_floor` | `std::midpoint` (C++20, `<numeric>`) | no overflow, but rounds **towards the first argument**, not down |
| `add_overflows` | `__builtin_add_overflow` (GCC, Clang), C23 `ckd_add` | C++26 adds saturating `std::add_sat` and `std::saturate_cast` |
| XOR swap | `std::swap` | |
| comparing signed with unsigned | `std::cmp_less` and friends (C++20, `<utility>`) | `-1 < 1u` is false; `std::cmp_less(-1, 1u)` is true |

## Your task

`bits.hpp` asks for `sign`, `magnitude`, `min_of`, `max_of`, `opposite_signs`, `negate_if`, `sign_extend`, `average_floor` and `add_overflows`, all branch-free and all free of undefined behavior. `main.cpp` (read-only) decodes 12-bit sensor samples, clamps them and averages two large counters.

## The tiers

- **Works**: each function against `std::min`, `std::max`, `std::llabs`, `std::midpoint` or a 64-bit model, on edges and random values; constant expressions (where undefined behavior is a compile error).
- **Robust**: `INT_MIN` and `INT_MAX` everywhere, width 32 and junk bits for `sign_extend`, the edges of `add_overflows`, all under UndefinedBehaviorSanitizer.
- **Fast**: no `if`, `?:`, `switch` or loops in any function.
- **Clean**: no `<algorithm>`, `<cstdlib>`, `<numeric>` or builtins; `add_overflows` works in the type it has, without widening to 64 bits.
