#include <bit>
#include <cstdint>
#include <string>
#include <vector>

#include "bits.hpp"
#include "zth_test.hpp"

using namespace bits;

namespace {
// Every 16-bit value placed low and high, every power of two and its neighbours, and pseudo-random words of every width.
std::vector<std::uint32_t> sample() {
    std::vector<std::uint32_t> v = {0u, 1u, 2u, 3u, 0x7FFFFFFFu, 0x80000000u, 0x80000001u, 0xFFFFFFFEu, 0xFFFFFFFFu};
    for (std::uint32_t x = 0; x <= 0xFFFFu; ++x) {
        v.push_back(x);
        v.push_back(x << 16);
    }
    for (unsigned k = 0; k < 32; ++k) {
        const std::uint32_t p = std::uint32_t{1} << k;
        v.insert(v.end(), {p, p - 1u, p + 1u, ~p, ~(p - 1u)});
    }
    ::zth::Lcg rng(3);
    for (int i = 0; i < 20000; ++i) v.push_back(((rng.next() << 1) ^ rng.next()) >> rng.below(32));
    return v;
}
std::string hex(std::uint32_t x) {
    const char* d = "0123456789ABCDEF";
    std::string s = "0x";
    for (int i = 28; i >= 0; i -= 4) s += d[(x >> i) & 0xFu];
    return s;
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
std::string first_loop(const std::string& code) {
    for (const char* w : {"for", "while", "do", "goto"})
        if (!::zth::find_word(code, w).empty()) return w;
    return "";
}
}  // namespace

// ================================================ Works =======================================================
ZTH_TEST("works", "the de Bruijn table maps each of the 32 top-5-bit patterns back to its shift") {
    const auto t = make_debruijn_table();
    for (unsigned i = 0; i < 32; ++i)
        if (t[(kDeBruijn << i) >> 27] != i) return ::zth::fail("entry " + std::to_string((kDeBruijn << i) >> 27) + " should be " + std::to_string(i) + ", is " + std::to_string(t[(kDeBruijn << i) >> 27]));
    ZTH_EXPECT_EQ(int{kDeBruijnTable[0]}, 0);
    ZTH_EXPECT_EQ(int{kDeBruijnTable[1]}, 1);
}
ZTH_TEST("works", "trailing_zeros agrees with std::countr_zero (32 for zero)") {
    ZTH_EXPECT_EQ(trailing_zeros(1u), 0);
    ZTH_EXPECT_EQ(trailing_zeros(12u), 2);
    ZTH_EXPECT_EQ(trailing_zeros(0x80000000u), 31);
    ZTH_EXPECT_EQ(trailing_zeros(0u), 32);
    for (std::uint32_t x : sample())
        if (trailing_zeros(x) != std::countr_zero(x)) return ::zth::fail("trailing_zeros(" + hex(x) + ") = " + std::to_string(trailing_zeros(x)) + ", expected " + std::to_string(std::countr_zero(x)));
}
ZTH_TEST("works", "smear_right copies the highest 1 into every lower position") {
    ZTH_EXPECT_EQ(smear_right(0u), 0u);
    ZTH_EXPECT_EQ(smear_right(0b0010'0100u), 0b0011'1111u);
    ZTH_EXPECT_EQ(smear_right(0x80000000u), 0xFFFFFFFFu);
    for (std::uint32_t x : sample()) {
        const std::uint32_t expected = x == 0 ? 0u : ~std::uint32_t{0} >> std::countl_zero(x);
        if (smear_right(x) != expected) return ::zth::fail("smear_right(" + hex(x) + ") = " + hex(smear_right(x)) + ", expected " + hex(expected));
    }
}
ZTH_TEST("works", "floor_pow2 agrees with std::bit_floor") {
    ZTH_EXPECT_EQ(floor_pow2(0u), 0u);
    ZTH_EXPECT_EQ(floor_pow2(1u), 1u);
    ZTH_EXPECT_EQ(floor_pow2(100u), 64u);
    ZTH_EXPECT_EQ(floor_pow2(0xFFFFFFFFu), 0x80000000u);
    for (std::uint32_t x : sample())
        if (floor_pow2(x) != std::bit_floor(x)) return ::zth::fail("floor_pow2(" + hex(x) + ") = " + hex(floor_pow2(x)));
}
ZTH_TEST("works", "ceil_pow2 agrees with std::bit_ceil (1 for 0 and 1, exact powers stay)") {
    ZTH_EXPECT_EQ(ceil_pow2(0u), 1u);
    ZTH_EXPECT_EQ(ceil_pow2(1u), 1u);
    ZTH_EXPECT_EQ(ceil_pow2(2u), 2u);
    ZTH_EXPECT_EQ(ceil_pow2(3u), 4u);
    ZTH_EXPECT_EQ(ceil_pow2(1000u), 1024u);
    ZTH_EXPECT_EQ(ceil_pow2(1024u), 1024u);
    ZTH_EXPECT_EQ(ceil_pow2(0x80000000u), 0x80000000u);
    for (std::uint32_t x : sample())
        if (x <= 0x80000000u && ceil_pow2(x) != std::bit_ceil(x)) return ::zth::fail("ceil_pow2(" + hex(x) + ") = " + hex(ceil_pow2(x)));
}
ZTH_TEST("works", "bit_width and leading_zeros agree with std::bit_width and std::countl_zero") {
    ZTH_EXPECT_EQ(bit_width(0u), 0);
    ZTH_EXPECT_EQ(bit_width(1u), 1);
    ZTH_EXPECT_EQ(bit_width(255u), 8);
    ZTH_EXPECT_EQ(bit_width(256u), 9);
    ZTH_EXPECT_EQ(leading_zeros(0u), 32);
    ZTH_EXPECT_EQ(leading_zeros(1u), 31);
    ZTH_EXPECT_EQ(leading_zeros(0x80000000u), 0);
    for (std::uint32_t x : sample()) {
        if (bit_width(x) != std::bit_width(x)) return ::zth::fail("bit_width(" + hex(x) + ") = " + std::to_string(bit_width(x)));
        if (leading_zeros(x) != std::countl_zero(x)) return ::zth::fail("leading_zeros(" + hex(x) + ") = " + std::to_string(leading_zeros(x)));
    }
}
ZTH_TEST("works", "decimal_digits is the length of std::to_string(x)") {
    ZTH_EXPECT_EQ(decimal_digits(0u), 1);
    ZTH_EXPECT_EQ(decimal_digits(9u), 1);
    ZTH_EXPECT_EQ(decimal_digits(10u), 2);
    ZTH_EXPECT_EQ(decimal_digits(999999999u), 9);
    ZTH_EXPECT_EQ(decimal_digits(1000000000u), 10);
    ZTH_EXPECT_EQ(decimal_digits(4294967295u), 10);
    for (std::uint32_t x : sample())
        if (decimal_digits(x) != static_cast<int>(std::to_string(x).size())) return ::zth::fail("decimal_digits(" + std::to_string(x) + ") = " + std::to_string(decimal_digits(x)));
}
ZTH_TEST("works", "every function can be used in a constant expression") {
    constexpr int a = trailing_zeros(64u) + bit_width(64u) + leading_zeros(64u) + decimal_digits(64u);
    constexpr std::uint32_t b = smear_right(64u) + floor_pow2(100u) + ceil_pow2(100u);
    ZTH_EXPECT_EQ(a, 6 + 7 + 25 + 2);
    ZTH_EXPECT_EQ(b, 127u + 64u + 128u);
}

// ================================================ Robust ======================================================
ZTH_TEST("robust", "every power of ten and its neighbours has the right number of digits") {
    std::uint32_t p = 1;
    for (int d = 1; d <= 10; ++d) {
        if (decimal_digits(p) != d) return ::zth::fail("decimal_digits(" + std::to_string(p) + ") = " + std::to_string(decimal_digits(p)));
        if (p > 1 && decimal_digits(p - 1) != d - 1) return ::zth::fail("decimal_digits(" + std::to_string(p - 1) + ") = " + std::to_string(decimal_digits(p - 1)));
        if (decimal_digits(p + 1) != d) return ::zth::fail("decimal_digits(" + std::to_string(p + 1) + ") = " + std::to_string(decimal_digits(p + 1)));
        if (d < 10) p *= 10;
    }
}
ZTH_TEST("robust", "every power of two and its neighbours, for all functions") {
    for (unsigned k = 0; k < 32; ++k) {
        const std::uint32_t p = std::uint32_t{1} << k;
        for (std::uint32_t x : {p - 1u, p, p + 1u}) {
            if (trailing_zeros(x) != std::countr_zero(x) || bit_width(x) != std::bit_width(x) || leading_zeros(x) != std::countl_zero(x) || floor_pow2(x) != std::bit_floor(x))
                return ::zth::fail("wrong around 2^" + std::to_string(k) + " for x = " + hex(x));
            if (x <= 0x80000000u && ceil_pow2(x) != std::bit_ceil(x)) return ::zth::fail("ceil_pow2(" + hex(x) + ") = " + hex(ceil_pow2(x)));
        }
    }
}
ZTH_TEST("robust", "the highest-bit functions use the HIGHEST bit, even when lower bits are set") {
    ZTH_EXPECT_EQ(bit_width(0x80000001u), 32);
    ZTH_EXPECT_EQ(leading_zeros(0x0000FFFFu), 16);
    ZTH_EXPECT_EQ(floor_pow2(0x0001FFFFu), 0x00010000u);
    ZTH_EXPECT_EQ(trailing_zeros(0xFFFF0000u), 16);
    ZTH_EXPECT_EQ(smear_right(0x40000001u), 0x7FFFFFFFu);
}

// ================================================ Fast ========================================================
ZTH_TEST("fast", "no loops: only make_debruijn_table may loop (it runs at compile time)") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    for (const char* f : {"trailing_zeros", "smear_right", "floor_pow2", "ceil_pow2", "bit_width", "leading_zeros", "decimal_digits"}) {
        const std::string body = body_of(code, f);
        if (body.empty()) return ::zth::fail(std::string("could not find the definition of ") + f);
        const std::string l = first_loop(body);
        if (!l.empty()) return ::zth::fail(std::string(f) + " uses `" + l + "`: it has a fixed number of steps");
    }
}
ZTH_TEST("fast", "trailing_zeros uses the compile-time table, and decimal_digits does not divide") {
    constexpr int at_compile_time = kDeBruijnTable[31];
    ZTH_EXPECT_TRUE(at_compile_time >= 0);
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    ZTH_EXPECT_FALSE(::zth::find_word(body_of(code, "trailing_zeros"), "kDeBruijnTable").empty());
    const std::string digits = body_of(code, "decimal_digits");
    ZTH_EXPECT_TRUE(digits.find('/') == std::string::npos && digits.find('%') == std::string::npos);
}

// ================================================ Clean =======================================================
ZTH_TEST("clean", "written by hand: no <bit>, no builtins, no floating point") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    ZTH_EXPECT_TRUE(code.find("<bit>") == std::string::npos);
    ZTH_EXPECT_TRUE(code.find("__builtin") == std::string::npos);
    for (const char* word : {"countr_zero", "countl_zero", "bit_floor", "bit_ceil", "bit_cast", "double", "float", "log2", "log10", "pow", "cmath"}) ZTH_EXPECT_TRUE(::zth::find_word(code, word).empty());
}
ZTH_TEST("clean", "the functions build on each other: bit_width, leading_zeros and decimal_digits reuse the others") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    ZTH_EXPECT_FALSE(::zth::find_word(body_of(code, "leading_zeros"), "bit_width").empty() && ::zth::find_word(body_of(code, "leading_zeros"), "smear_right").empty());
    ZTH_EXPECT_FALSE(::zth::find_word(body_of(code, "decimal_digits"), "bit_width").empty() && ::zth::find_word(body_of(code, "decimal_digits"), "leading_zeros").empty());
}
