#include <bit>
#include <cstdint>
#include <string>
#include <type_traits>
#include <vector>

#include "bits.hpp"
#include "zth_test.hpp"

using namespace bits;

namespace {
std::vector<std::uint32_t> sample() {
    std::vector<std::uint32_t> v = {0u, 1u, 0x80000000u, 0xFFFFFFFFu, 0x12345678u, 0xAAAAAAAAu, 0x0000FFFFu, 0xF0000000u};
    for (std::uint32_t x = 0; x <= 0xFFFFu; x += 3) {
        v.push_back(x);
        v.push_back(x << 16);
    }
    ::zth::Lcg rng(5);
    for (int i = 0; i < 20000; ++i) v.push_back((rng.next() << 1) ^ rng.next());
    return v;
}
std::string hex(std::uint64_t x) {
    const char* d = "0123456789ABCDEF";
    std::string s = "0x";
    for (int i = 60; i >= 0; i -= 4) s += d[(x >> i) & 0xFu];
    return s;
}
// Independent, bit-by-bit models.
std::uint32_t reverse_model(std::uint32_t x) {
    std::uint32_t r = 0;
    for (int i = 0; i < 32; ++i) r |= ((x >> i) & 1u) << (31 - i);
    return r;
}
std::uint32_t morton_model(std::uint32_t x, std::uint32_t y) {
    std::uint32_t r = 0;
    for (int i = 0; i < 16; ++i) r |= (((x >> i) & 1u) << (2 * i)) | (((y >> i) & 1u) << (2 * i + 1));
    return r;
}
// The body of function `name` in `code` (comments and literals blanked), or "" when there is no definition.
std::string body_of(const std::string& code, const std::string& name) {
    for (std::size_t at : ::zth::find_word(code, name)) {
        std::size_t p = code.find('(', at);
        if (p == std::string::npos) continue;
        int depth = 0;
        for (; p < code.size(); ++p) {
            if (code[p] == '(') ++depth;
            if (code[p] == ')' && --depth == 0) break;
        }
        std::size_t q = p + 1;
        while (q < code.size() && std::string("{;,)}=").find(code[q]) == std::string::npos) ++q;
        if (q >= code.size() || code[q] != '{') continue;
        std::size_t end = q;
        for (depth = 0; end < code.size(); ++end) {
            if (code[end] == '{') ++depth;
            if (code[end] == '}' && --depth == 0) break;
        }
        return code.substr(q, end - q + 1);
    }
    return "";
}
std::string first_branch(const std::string& code) {
    for (const char* w : {"if", "else", "for", "while", "do", "switch", "goto"})
        if (!::zth::find_word(code, w).empty()) return w;
    if (code.find('?') != std::string::npos) return "?:";
    return "";
}
}  // namespace

// ================================================ Works =======================================================
ZTH_TEST("works", "reverse_bits mirrors the word: bit i becomes bit 31 - i") {
    ZTH_EXPECT_EQ(reverse_bits(1u), 0x80000000u);
    ZTH_EXPECT_EQ(reverse_bits(0x80000000u), 1u);
    ZTH_EXPECT_EQ(reverse_bits(0x0000000Fu), 0xF0000000u);
    ZTH_EXPECT_EQ(reverse_bits(0x12345678u), 0x1E6A2C48u);
    for (std::uint32_t x : sample())
        if (reverse_bits(x) != reverse_model(x)) return ::zth::fail("reverse_bits(" + hex(x) + ") = " + hex(reverse_bits(x)) + ", expected " + hex(reverse_model(x)));
}
ZTH_TEST("works", "rotate_left and rotate_right agree with std::rotl and std::rotr for every count from -64 to 64") {
    ZTH_EXPECT_EQ(rotate_left(0x80000001u, 1), 0x00000003u);
    ZTH_EXPECT_EQ(rotate_right(0x80000001u, 1), 0xC0000000u);
    ZTH_EXPECT_EQ(rotate_left(0x12345678u, 0), 0x12345678u);
    ZTH_EXPECT_EQ(rotate_left(0x12345678u, 32), 0x12345678u);
    const auto v = sample();
    for (std::size_t i = 0; i < v.size(); i += 61)
        for (int n = -64; n <= 64; ++n) {
            if (rotate_left(v[i], n) != std::rotl(v[i], n)) return ::zth::fail("rotate_left(" + hex(v[i]) + ", " + std::to_string(n) + ") = " + hex(rotate_left(v[i], n)));
            if (rotate_right(v[i], n) != std::rotr(v[i], n)) return ::zth::fail("rotate_right(" + hex(v[i]) + ", " + std::to_string(n) + ") = " + hex(rotate_right(v[i], n)));
        }
}
ZTH_TEST("works", "byte_swap32 and byte_swap64 agree with std::byteswap (C++23)") {
    ZTH_EXPECT_EQ(byte_swap32(0x11223344u), 0x44332211u);
    ZTH_EXPECT_EQ(byte_swap64(0x1122334455667788ull), 0x8877665544332211ull);
    for (std::uint32_t x : sample()) {
        if (byte_swap32(x) != std::byteswap(x)) return ::zth::fail("byte_swap32(" + hex(x) + ") = " + hex(byte_swap32(x)));
        const std::uint64_t w = (std::uint64_t{x} << 32) | std::rotl(x, 7);
        if (byte_swap64(w) != std::byteswap(w)) return ::zth::fail("byte_swap64(" + hex(w) + ") = " + hex(byte_swap64(w)));
    }
}
ZTH_TEST("works", "spread_bits and compact_bits on every 16-bit value") {
    ZTH_EXPECT_EQ(spread_bits(0b1111), 0b01010101u);
    ZTH_EXPECT_EQ(spread_bits(0xFFFF), 0x55555555u);
    ZTH_EXPECT_EQ(compact_bits(0x55555555u), std::uint16_t{0xFFFF});
    for (std::uint32_t v = 0; v <= 0xFFFFu; ++v) {
        const auto x = static_cast<std::uint16_t>(v);
        if (spread_bits(x) != morton_model(x, 0)) return ::zth::fail("spread_bits(" + hex(x) + ") = " + hex(spread_bits(x)));
        if (compact_bits(morton_model(x, 0)) != x) return ::zth::fail("compact_bits(" + hex(morton_model(x, 0)) + ") = " + hex(compact_bits(morton_model(x, 0))));
    }
}
ZTH_TEST("works", "morton_encode interleaves x (even bits) and y (odd bits); morton_x and morton_y undo it") {
    ZTH_EXPECT_EQ(morton_encode(0, 0), 0u);
    ZTH_EXPECT_EQ(morton_encode(1, 0), 1u);
    ZTH_EXPECT_EQ(morton_encode(0, 1), 2u);
    ZTH_EXPECT_EQ(morton_encode(3, 3), 15u);
    ZTH_EXPECT_EQ(morton_encode(0xFFFF, 0), 0x55555555u);
    ::zth::Lcg rng(16);
    for (int i = 0; i < 20000; ++i) {
        const auto x = static_cast<std::uint16_t>(rng.next()), y = static_cast<std::uint16_t>(rng.next());
        const std::uint32_t code = morton_encode(x, y);
        if (code != morton_model(x, y)) return ::zth::fail("morton_encode(" + std::to_string(x) + ", " + std::to_string(y) + ") = " + hex(code));
        if (morton_x(code) != x || morton_y(code) != y) return ::zth::fail("decoding " + hex(code) + " gives (" + std::to_string(morton_x(code)) + ", " + std::to_string(morton_y(code)) + ")");
    }
}
ZTH_TEST("works", "Gray code: consecutive values differ in one bit, and from_gray undoes to_gray") {
    ZTH_EXPECT_EQ(to_gray(0u), 0u);
    ZTH_EXPECT_EQ(to_gray(1u), 1u);
    ZTH_EXPECT_EQ(to_gray(2u), 3u);
    ZTH_EXPECT_EQ(to_gray(3u), 2u);
    ZTH_EXPECT_EQ(to_gray(4u), 6u);
    for (std::uint32_t x = 0; x < 70000u; ++x)
        if (std::popcount(to_gray(x) ^ to_gray(x + 1)) != 1) return ::zth::fail("to_gray(" + std::to_string(x) + ") and to_gray(" + std::to_string(x + 1) + ") differ in more than one bit");
    for (std::uint32_t x : sample())
        if (from_gray(to_gray(x)) != x) return ::zth::fail("from_gray(to_gray(" + hex(x) + ")) = " + hex(from_gray(to_gray(x))));
}
ZTH_TEST("works", "every function can be used in a constant expression") {
    constexpr std::uint32_t a = reverse_bits(1u) ^ rotate_left(1u, 3) ^ rotate_right(1u, 3) ^ byte_swap32(0xFFu);
    constexpr std::uint64_t b = byte_swap64(0xFFull);
    constexpr std::uint32_t c = morton_encode(2, 3) + morton_x(14u) + morton_y(14u) + spread_bits(3) + compact_bits(5u);
    constexpr std::uint32_t d = from_gray(to_gray(12345u));
    ZTH_EXPECT_EQ(a, 0x80000000u ^ 8u ^ 0x20000000u ^ 0xFF000000u);
    ZTH_EXPECT_EQ(b, 0xFF00000000000000ull);
    ZTH_EXPECT_EQ(c, 14u + 2u + 3u + 5u + 3u);
    ZTH_EXPECT_EQ(d, 12345u);
}

// ================================================ Robust ======================================================
ZTH_TEST("robust", "rotations by 0, 32, multiples of 32 and extreme counts are exact") {
    for (int n : {0, 32, -32, 64, 96, -96, 2147483647, -2147483647 - 1, 2147483616}) {
        if (rotate_left(0xDEADBEEFu, n) != std::rotl(0xDEADBEEFu, n)) return ::zth::fail("rotate_left(0xDEADBEEF, " + std::to_string(n) + ") = " + hex(rotate_left(0xDEADBEEFu, n)));
        if (rotate_right(0xDEADBEEFu, n) != std::rotr(0xDEADBEEFu, n)) return ::zth::fail("rotate_right(0xDEADBEEF, " + std::to_string(n) + ") = " + hex(rotate_right(0xDEADBEEFu, n)));
    }
}
// A shift by 32 or more is undefined behavior, and undefined behavior is not allowed in a constant expression: so a
// rotation that is a valid constant expression for count N has no undefined shift for N (on the hardware, x86 hides it).
template <int N>
constexpr bool rotation_is_defined = requires {
    typename std::integral_constant<std::uint32_t, rotate_left(0x12345678u, N)>;
    typename std::integral_constant<std::uint32_t, rotate_right(0x12345678u, N)>;
};
ZTH_TEST("robust", "no undefined shift for any count (each rotation must be a valid constant expression)") {
    ZTH_EXPECT_TRUE(rotation_is_defined<0>);
    ZTH_EXPECT_TRUE(rotation_is_defined<32>);
    ZTH_EXPECT_TRUE(rotation_is_defined<-32>);
    ZTH_EXPECT_TRUE(rotation_is_defined<64>);
    ZTH_EXPECT_TRUE(rotation_is_defined<1>);
    ZTH_EXPECT_TRUE(rotation_is_defined<31>);
    ZTH_EXPECT_TRUE(rotation_is_defined<-1>);
    ZTH_EXPECT_TRUE(rotation_is_defined<33>);
}
ZTH_TEST("robust", "applying reverse or byte swap twice gives the original back") {
    for (std::uint32_t x : sample()) {
        if (reverse_bits(reverse_bits(x)) != x) return ::zth::fail("reverse_bits twice changes " + hex(x));
        if (byte_swap32(byte_swap32(x)) != x) return ::zth::fail("byte_swap32 twice changes " + hex(x));
    }
}
ZTH_TEST("robust", "compact_bits ignores the odd bits, and the corners of the Morton grid decode") {
    ZTH_EXPECT_EQ(compact_bits(0xAAAAAAAAu), std::uint16_t{0});
    ZTH_EXPECT_EQ(compact_bits(0xFFFFFFFFu), std::uint16_t{0xFFFF});
    ZTH_EXPECT_EQ(morton_encode(0xFFFF, 0xFFFF), 0xFFFFFFFFu);
    ZTH_EXPECT_EQ(morton_encode(0, 0xFFFF), 0xAAAAAAAAu);
    ZTH_EXPECT_EQ(morton_x(0xFFFFFFFFu), std::uint16_t{0xFFFF});
    ZTH_EXPECT_EQ(morton_y(0xAAAAAAAAu), std::uint16_t{0xFFFF});
    ZTH_EXPECT_EQ(morton_y(0x55555555u), std::uint16_t{0});
}
ZTH_TEST("robust", "Gray code at the top of the range") {
    ZTH_EXPECT_EQ(to_gray(0xFFFFFFFFu), 0x80000000u);
    ZTH_EXPECT_EQ(from_gray(0x80000000u), 0xFFFFFFFFu);
    ZTH_EXPECT_EQ(std::popcount(to_gray(0x7FFFFFFFu) ^ to_gray(0x80000000u)), 1);
}

// ================================================ Fast ========================================================
ZTH_TEST("fast", "no loops and no branches: every function is a fixed sequence of shifts and masks") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    for (const char* f : {"reverse_bits", "rotate_left", "rotate_right", "byte_swap32", "byte_swap64", "spread_bits", "compact_bits", "morton_encode", "morton_x", "morton_y", "to_gray", "from_gray"}) {
        const std::string body = body_of(code, f);
        if (body.empty()) return ::zth::fail(std::string("could not find the definition of ") + f);
        const std::string b = first_branch(body);
        if (!b.empty()) return ::zth::fail(std::string(f) + " uses `" + b + "`");
    }
}

// ================================================ Clean =======================================================
ZTH_TEST("clean", "written by hand: no <bit>, no compiler builtins or intrinsics") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    ZTH_EXPECT_TRUE(code.find("<bit>") == std::string::npos);
    ZTH_EXPECT_TRUE(code.find("__builtin") == std::string::npos);
    ZTH_EXPECT_TRUE(code.find("immintrin") == std::string::npos);
    for (const char* word : {"rotl", "rotr", "byteswap", "_pdep_u32", "_pext_u32"}) ZTH_EXPECT_TRUE(::zth::find_word(code, word).empty());
}
ZTH_TEST("clean", "the Morton functions are built from spread_bits and compact_bits") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    ZTH_EXPECT_FALSE(::zth::find_word(body_of(code, "morton_encode"), "spread_bits").empty());
    ZTH_EXPECT_FALSE(::zth::find_word(body_of(code, "morton_x"), "compact_bits").empty());
    ZTH_EXPECT_FALSE(::zth::find_word(body_of(code, "morton_y"), "compact_bits").empty());
}
