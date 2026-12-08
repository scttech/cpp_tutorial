# Fast path: what's different in C++

- **Strict aliasing:** reading an object through a pointer to an unrelated type (`*reinterpret_cast<std::uint64_t*>(char_ptr)`) is undefined behavior, and so is a misaligned load. `std::memcpy` into a local or assembling from bytes is the defined way, and costs nothing: compilers emit one load. Reading *any* object as `char`, `unsigned char` or `std::byte` is allowed.
- **`char` is a distinct type** that may be signed or unsigned. Convert through `unsigned char` (or use `std::byte` / `std::uint8_t`) before shifting or multiplying, or a byte of `0xE9` becomes `0xFFFFFFFFFFFFFFE9`.
- **Use the library for real searches:** `std::string_view::find`, `std::memchr` and `std::ranges::find` on contiguous bytes are vectorised with SSE2/AVX2/NEON. SWAR is what they fall back to, and what you write in `constexpr` code or for a check the library does not have ("any control character?").
- **Portable SIMD:** C++26 adds `std::simd` (`<simd>`), based on the Parallelism TS v2's `std::experimental::simd`, which GCC already ships. Until then, intrinsics (`<immintrin.h>`, `<arm_neon.h>`) or libraries such as Highway and xsimd.
- **Gosper's hack needs `countr_zero`** (or a division: `((t & -t) / (v & -v)) >> 1`, which is slower). Like every hand-written trick it has an edge: the last combination of k bits overflows into a smaller number, so stop the loop on a bound, not on the value.
- Rust's `memchr` crate, Go's `bytealg` and Java's `String.indexOf` intrinsics all use the same word-at-a-time and vector ideas.
