#include <bit>
#include <bitset>
#include <cstdint>
#include <string>
#include <vector>

#include "bits.hpp"
#include "zth_test.hpp"

using namespace bits;

namespace {
// Interesting 32-bit values: every 16-bit value placed low and high, plus edges and some pseudo-random words.
std::vector<std::uint32_t> sample(bool all16) {
    std::vector<std::uint32_t> v = {0u, 1u, 2u, 3u, 0x7FFFFFFFu, 0x80000000u, 0x80000001u, 0xFFFFFFFEu, 0xFFFFFFFFu, 0xAAAAAAAAu, 0x55555555u};
    for (std::uint32_t x = 0; x <= 0xFFFFu; x += all16 ? 1u : 37u) {
        v.push_back(x);
        v.push_back(x << 16);
        v.push_back((x << 16) | 0xFFFFu);
    }
    ::zth::Lcg rng(2024);
    for (int i = 0; i < 4000; ++i) v.push_back((rng.next() << 1) ^ rng.next());
    return v;
}
std::string hex(std::uint32_t x) {
    const char* d = "0123456789ABCDEF";
    std::string s = "0x";
    for (int i = 28; i >= 0; i -= 4) s += d[(x >> i) & 0xFu];
    return s;
}
// A bit-by-bit model of merge_bits, independent of any trick.
std::uint32_t merge_model(std::uint32_t a, std::uint32_t b, std::uint32_t m) {
    std::uint32_t r = 0;
    for (unsigned k = 0; k < 32; ++k) r |= (((m >> k) & 1u) ? (b >> k) & 1u : (a >> k) & 1u) << k;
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
// The first branch or loop keyword in `code`, or "" when it has none.
std::string first_branch(const std::string& code) {
    for (const char* w : {"if", "else", "for", "while", "do", "switch", "goto"})
        if (!::zth::find_word(code, w).empty()) return w;
    if (code.find('?') != std::string::npos) return "?:";
    return "";
}
const char* const kFunctions[] = {"set_bit", "clear_bit", "toggle_bit", "test_bit", "assign_bit", "merge_bits", "low_mask", "lowest_set_bit",
                                  "clear_lowest_set_bit", "lowest_clear_bit", "set_lowest_clear_bit", "is_power_of_two", "align_down", "align_up", "is_aligned"};
}  // namespace

// ================================================ Works =======================================================
ZTH_TEST("works", "set_bit, clear_bit and toggle_bit change only bit k (checked against std::bitset)") {
    for (std::uint32_t x : sample(false)) {
        for (unsigned k = 0; k < 32; ++k) {
            const std::bitset<32> b(x);
            if (set_bit(x, k) != std::bitset<32>(b).set(k).to_ulong()) return ::zth::fail("set_bit(" + hex(x) + ", " + std::to_string(k) + ") = " + hex(set_bit(x, k)));
            if (clear_bit(x, k) != std::bitset<32>(b).reset(k).to_ulong()) return ::zth::fail("clear_bit(" + hex(x) + ", " + std::to_string(k) + ") = " + hex(clear_bit(x, k)));
            if (toggle_bit(x, k) != std::bitset<32>(b).flip(k).to_ulong()) return ::zth::fail("toggle_bit(" + hex(x) + ", " + std::to_string(k) + ") = " + hex(toggle_bit(x, k)));
        }
    }
}
ZTH_TEST("works", "test_bit reads bit k, including the top bit 31") {
    ZTH_EXPECT_TRUE(test_bit(0b1000u, 3));
    ZTH_EXPECT_FALSE(test_bit(0b1000u, 2));
    ZTH_EXPECT_TRUE(test_bit(0x80000000u, 31));
    ZTH_EXPECT_FALSE(test_bit(0x7FFFFFFFu, 31));
    for (std::uint32_t x : sample(false))
        for (unsigned k = 0; k < 32; ++k)
            if (test_bit(x, k) != std::bitset<32>(x).test(k)) return ::zth::fail("test_bit(" + hex(x) + ", " + std::to_string(k) + ") is wrong");
}
ZTH_TEST("works", "assign_bit sets bit k to the value given, and leaves the other bits alone") {
    ZTH_EXPECT_EQ(assign_bit(0b0000u, 2, true), 0b0100u);
    ZTH_EXPECT_EQ(assign_bit(0b1111u, 2, false), 0b1011u);
    ZTH_EXPECT_EQ(assign_bit(0b0100u, 2, true), 0b0100u);
    ZTH_EXPECT_EQ(assign_bit(0xFFFFFFFFu, 31, false), 0x7FFFFFFFu);
    for (std::uint32_t x : sample(false))
        for (unsigned k = 0; k < 32; ++k)
            for (bool v : {false, true})
                if (assign_bit(x, k, v) != std::bitset<32>(x).set(k, v).to_ulong())
                    return ::zth::fail("assign_bit(" + hex(x) + ", " + std::to_string(k) + ", " + (v ? "true" : "false") + ") = " + hex(assign_bit(x, k, v)));
}
ZTH_TEST("works", "merge_bits takes b's bits where the mask is 1 and a's bits where it is 0") {
    ZTH_EXPECT_EQ(merge_bits(0x12345678u, 0xABCDEF01u, 0x0000FFFFu), 0x1234EF01u);
    ZTH_EXPECT_EQ(merge_bits(0x12345678u, 0xABCDEF01u, 0u), 0x12345678u);
    ZTH_EXPECT_EQ(merge_bits(0x12345678u, 0xABCDEF01u, 0xFFFFFFFFu), 0xABCDEF01u);
    ::zth::Lcg rng(7);
    for (int i = 0; i < 20000; ++i) {
        const std::uint32_t a = (rng.next() << 1) ^ rng.next(), b = (rng.next() << 1) ^ rng.next(), m = (rng.next() << 1) ^ rng.next();
        if (merge_bits(a, b, m) != merge_model(a, b, m)) return ::zth::fail("merge_bits(" + hex(a) + ", " + hex(b) + ", " + hex(m) + ") = " + hex(merge_bits(a, b, m)));
    }
}
ZTH_TEST("works", "low_mask(n) has the lowest n bits set, from n = 0 up to and including n = 32") {
    ZTH_EXPECT_EQ(low_mask(0), 0u);
    ZTH_EXPECT_EQ(low_mask(1), 1u);
    ZTH_EXPECT_EQ(low_mask(4), 0xFu);
    ZTH_EXPECT_EQ(low_mask(31), 0x7FFFFFFFu);
    ZTH_EXPECT_EQ(low_mask(32), 0xFFFFFFFFu);
    for (unsigned n = 0; n <= 32; ++n)
        if (std::popcount(low_mask(n)) != static_cast<int>(n) || std::countr_one(low_mask(n)) != static_cast<int>(n)) return ::zth::fail("low_mask(" + std::to_string(n) + ") = " + hex(low_mask(n)));
}
ZTH_TEST("works", "lowest_set_bit and clear_lowest_set_bit, on every 16-bit value and more") {
    ZTH_EXPECT_EQ(lowest_set_bit(12u), 4u);
    ZTH_EXPECT_EQ(clear_lowest_set_bit(12u), 8u);
    ZTH_EXPECT_EQ(lowest_set_bit(0u), 0u);
    ZTH_EXPECT_EQ(clear_lowest_set_bit(0u), 0u);
    ZTH_EXPECT_EQ(lowest_set_bit(0x80000000u), 0x80000000u);
    for (std::uint32_t x : sample(true)) {
        const std::uint32_t expected = x == 0 ? 0u : std::uint32_t{1} << std::countr_zero(x);
        if (lowest_set_bit(x) != expected) return ::zth::fail("lowest_set_bit(" + hex(x) + ") = " + hex(lowest_set_bit(x)) + ", expected " + hex(expected));
        if (clear_lowest_set_bit(x) != (x ^ expected)) return ::zth::fail("clear_lowest_set_bit(" + hex(x) + ") = " + hex(clear_lowest_set_bit(x)));
    }
}
ZTH_TEST("works", "lowest_clear_bit and set_lowest_clear_bit, on every 16-bit value and more") {
    ZTH_EXPECT_EQ(lowest_clear_bit(11u), 4u);
    ZTH_EXPECT_EQ(set_lowest_clear_bit(11u), 15u);
    ZTH_EXPECT_EQ(lowest_clear_bit(0u), 1u);
    ZTH_EXPECT_EQ(lowest_clear_bit(0xFFFFFFFFu), 0u);
    ZTH_EXPECT_EQ(set_lowest_clear_bit(0xFFFFFFFFu), 0xFFFFFFFFu);
    for (std::uint32_t x : sample(true)) {
        const std::uint32_t expected = x == 0xFFFFFFFFu ? 0u : std::uint32_t{1} << std::countr_one(x);
        if (lowest_clear_bit(x) != expected) return ::zth::fail("lowest_clear_bit(" + hex(x) + ") = " + hex(lowest_clear_bit(x)) + ", expected " + hex(expected));
        if (set_lowest_clear_bit(x) != (x | expected)) return ::zth::fail("set_lowest_clear_bit(" + hex(x) + ") = " + hex(set_lowest_clear_bit(x)));
    }
}
ZTH_TEST("works", "is_power_of_two agrees with std::has_single_bit (and 0 is not a power of two)") {
    ZTH_EXPECT_FALSE(is_power_of_two(0u));
    ZTH_EXPECT_TRUE(is_power_of_two(1u));
    ZTH_EXPECT_TRUE(is_power_of_two(0x80000000u));
    ZTH_EXPECT_FALSE(is_power_of_two(6u));
    for (std::uint32_t x : sample(true))
        if (is_power_of_two(x) != std::has_single_bit(x)) return ::zth::fail("is_power_of_two(" + hex(x) + ") is wrong");
}
ZTH_TEST("works", "align_down, align_up and is_aligned for every power-of-two alignment up to 4096") {
    ZTH_EXPECT_EQ(align_up(13u, 8u), 16u);
    ZTH_EXPECT_EQ(align_up(16u, 8u), 16u);
    ZTH_EXPECT_EQ(align_down(13u, 8u), 8u);
    ZTH_EXPECT_EQ(align_up(0u, 4096u), 0u);
    ZTH_EXPECT_TRUE(is_aligned(24u, 8u));
    ZTH_EXPECT_FALSE(is_aligned(20u, 8u));
    for (std::uint32_t a = 1; a <= 4096u; a <<= 1)
        for (std::uint32_t x = 0; x < 20000u; x += 7) {
            if (align_down(x, a) != x / a * a) return ::zth::fail("align_down(" + std::to_string(x) + ", " + std::to_string(a) + ") = " + std::to_string(align_down(x, a)));
            if (align_up(x, a) != (x + a - 1) / a * a) return ::zth::fail("align_up(" + std::to_string(x) + ", " + std::to_string(a) + ") = " + std::to_string(align_up(x, a)));
            if (is_aligned(x, a) != (x % a == 0)) return ::zth::fail("is_aligned(" + std::to_string(x) + ", " + std::to_string(a) + ") is wrong");
        }
}
ZTH_TEST("works", "every function can be used in a constant expression") {
    constexpr std::uint32_t a = set_bit(clear_bit(toggle_bit(0xF0u, 0), 4), 8);
    constexpr std::uint32_t b = merge_bits(assign_bit(0u, 3, true), 0xFFu, low_mask(2));
    constexpr std::uint32_t c = lowest_set_bit(12u) | clear_lowest_set_bit(12u) | lowest_clear_bit(1u) | set_lowest_clear_bit(1u);
    constexpr bool d = test_bit(4u, 2) && is_power_of_two(64u) && is_aligned(align_up(5u, 4u), 4u) && align_down(7u, 4u) == 4u;
    ZTH_EXPECT_EQ(a, 0x1E1u);
    ZTH_EXPECT_EQ(b, 0xBu);
    ZTH_EXPECT_EQ(c, 0xFu);
    ZTH_EXPECT_TRUE(d);
}

// ================================================ Robust ======================================================
ZTH_TEST("robust", "the top bit: k = 31 everywhere, and words with only the top bit set") {
    ZTH_EXPECT_EQ(set_bit(0u, 31), 0x80000000u);
    ZTH_EXPECT_EQ(clear_bit(0xFFFFFFFFu, 31), 0x7FFFFFFFu);
    ZTH_EXPECT_EQ(toggle_bit(0x80000000u, 31), 0u);
    ZTH_EXPECT_EQ(assign_bit(0u, 31, true), 0x80000000u);
    ZTH_EXPECT_EQ(lowest_clear_bit(0x7FFFFFFFu), 0x80000000u);
    ZTH_EXPECT_EQ(set_lowest_clear_bit(0x7FFFFFFFu), 0xFFFFFFFFu);
    ZTH_EXPECT_EQ(clear_lowest_set_bit(0x80000000u), 0u);
}
ZTH_TEST("robust", "merge_bits with a mask of alternating bits, and a == b") {
    ZTH_EXPECT_EQ(merge_bits(0u, 0xFFFFFFFFu, 0xAAAAAAAAu), 0xAAAAAAAAu);
    ZTH_EXPECT_EQ(merge_bits(0xFFFFFFFFu, 0u, 0xAAAAAAAAu), 0x55555555u);
    ZTH_EXPECT_EQ(merge_bits(0x13572468u, 0x13572468u, 0x0F0F0F0Fu), 0x13572468u);
}
ZTH_TEST("robust", "alignment at the edges: alignment 1, values already aligned, and large values") {
    ZTH_EXPECT_EQ(align_up(12345u, 1u), 12345u);
    ZTH_EXPECT_EQ(align_down(12345u, 1u), 12345u);
    ZTH_EXPECT_TRUE(is_aligned(12345u, 1u));
    ZTH_EXPECT_EQ(align_up(0x7FFFFFF1u, 16u), 0x80000000u);
    ZTH_EXPECT_EQ(align_down(0xFFFFFFFFu, 0x80000000u), 0x80000000u);
    ZTH_EXPECT_EQ(align_up(0x80000000u, 0x80000000u), 0x80000000u);
    ZTH_EXPECT_TRUE(is_aligned(0x80000000u, 0x80000000u));
    ZTH_EXPECT_FALSE(is_aligned(0x40000000u, 0x80000000u));
}
ZTH_TEST("robust", "the clear-lowest loop counts the set bits of every 16-bit value (Kernighan's count)") {
    for (std::uint32_t x : sample(true)) {
        int n = 0;
        for (std::uint32_t v = x; v != 0 && n <= 32; v = clear_lowest_set_bit(v)) ++n;
        if (n != std::popcount(x)) return ::zth::fail("clearing the lowest bit of " + hex(x) + " until 0 took " + std::to_string(n) + " steps, expected " + std::to_string(std::popcount(x)));
    }
}
ZTH_TEST("robust", "walking the set bits with lowest_set_bit visits each one once, from the lowest up") {
    for (std::uint32_t x : {0xA5000003u, 0x80000001u, 0xFFFFFFFFu, 0u}) {
        std::uint32_t seen = 0, last = 0;
        for (std::uint32_t v = x; v != 0; v ^= lowest_set_bit(v)) {
            const std::uint32_t b = lowest_set_bit(v);
            if (b <= last || !is_power_of_two(b)) return ::zth::fail("walking " + hex(x) + " gave " + hex(b) + " after " + hex(last));
            seen |= b;
            last = b;
        }
        ZTH_EXPECT_EQ(seen, x);
    }
}

// ================================================ Fast ========================================================
ZTH_TEST("fast", "every function is branch-free and loop-free (no if, ?:, switch, for, while)") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    for (const char* f : kFunctions) {
        const std::string body = body_of(code, f);
        if (body.empty()) return ::zth::fail(std::string("could not find the definition of ") + f);
        const std::string b = first_branch(body);
        if (!b.empty()) return ::zth::fail(std::string(f) + " uses `" + b + "`: there is a one-line formula without it");
    }
}

// ================================================ Clean =======================================================
ZTH_TEST("clean", "written by hand: no <bit>, no <bitset>, no compiler builtins") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    for (const char* header : {"<bit>", "<bitset>"}) ZTH_EXPECT_TRUE(code.find(header) == std::string::npos);
    ZTH_EXPECT_TRUE(code.find("__builtin") == std::string::npos);
    for (const char* word : {"bitset", "has_single_bit", "countr_zero", "popcount", "bit_cast"}) ZTH_EXPECT_TRUE(::zth::find_word(code, word).empty());
}
ZTH_TEST("clean", "every function is constexpr, and there are no macros") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    for (const char* f : kFunctions) {
        const auto at = ::zth::find_word(code, f);
        if (at.empty()) return ::zth::fail(std::string("could not find ") + f);
        const std::size_t start = code.find_last_of(";{}", at[0]);  // the declaration starts after the previous statement
        const std::string head = code.substr(start == std::string::npos ? 0 : start + 1, at[0] - (start == std::string::npos ? 0 : start + 1));
        if (::zth::find_word(head, "constexpr").empty()) return ::zth::fail(std::string(f) + " is not declared constexpr");
    }
    ZTH_EXPECT_TRUE(::zth::find_word(code, "define").empty());
}
