# Fast path: what's different in C++

- **`std::rotl` / `std::rotr`** (C++20) and **`std::byteswap`** (C++23) in `<bit>` are the real-code versions: `constexpr`, unsigned types only (`byteswap` takes any integer), single instructions. Rust: `rotate_left`, `swap_bytes`, `reverse_bits`; Java: `Integer.rotateLeft`, `Integer.reverse`, `Integer.reverseBytes`.
- **No standard bit reversal.** Clang's `__builtin_bitreverse32` and ARM's `rbit` exist; GCC and x86 have nothing, so the five-step swap is what you write.
- **`std::endian::native`** (C++20) is `std::endian::little` or `std::endian::big`, a compile-time constant you can `if constexpr` on.
- **Reading bytes as an integer:** `*reinterpret_cast<const std::uint32_t*>(bytes)` breaks strict aliasing and may be misaligned (undefined behavior). Use `std::memcpy` into a local, `std::bit_cast` on a `std::array<std::byte, 4>`, or assemble from bytes with shifts; the compiler turns all three into one load.
- **Small types promote:** `std::uint16_t x; x << 8` is an `int`, so a 16-bit rotate written as `(x << s) | (x >> (16 - s))` keeps the bits that should have fallen off. Cast the result back to `std::uint16_t`, or use `std::rotl`, which is defined for every unsigned type.
- **x86 BMI2 `_pdep_u32` / `_pext_u32`** (`<immintrin.h>`, `-mbmi2`) do arbitrary bit scatter and gather in one instruction: Morton codes, chess move generation. They are not portable, so keep a shift-and-mask fallback.
