#include <bit>
#include <cstdint>
#include <string>
#include <vector>

#include "bits.hpp"
#include "zth_test.hpp"

using namespace bits;

namespace {
// Every 16-bit value placed low, high and both, plus edges and pseudo-random words.
std::vector<std::uint32_t> sample32() {
    std::vector<std::uint32_t> v = {0u, 1u, 0x7FFFFFFFu, 0x80000000u, 0xFFFFFFFEu, 0xFFFFFFFFu, 0xAAAAAAAAu, 0x55555555u, 0x0F0F0F0Fu, 0xF0F0F0F0u};
    for (std::uint32_t x = 0; x <= 0xFFFFu; ++x) {
        v.push_back(x);
        v.push_back(x << 16);
        v.push_back((x << 16) | (x ^ 0xFFFFu));
    }
    ::zth::Lcg rng(77);
    for (int i = 0; i < 20000; ++i) v.push_back((rng.next() << 1) ^ rng.next());
    return v;
}
std::vector<std::uint64_t> sample64() {
    std::vector<std::uint64_t> v = {0ull, 1ull, ~0ull, 1ull << 63, ~0ull >> 1, 0xAAAAAAAAAAAAAAAAull, 0xFFFFFFFF00000000ull, 0x00000000FFFFFFFFull, 0x8000000080000000ull};
    for (unsigned k = 0; k < 64; ++k) {
        v.push_back(1ull << k);
        v.push_back(~0ull << k);
        v.push_back(~0ull >> k);
    }
    ::zth::Lcg rng(64);
    for (int i = 0; i < 20000; ++i) {
        const std::uint64_t hi = (rng.next() << 1) ^ rng.next(), lo = (rng.next() << 1) ^ rng.next();
        v.push_back((hi << 32) | lo);
        v.push_back((hi << 32) & (lo * 0x9E3779B97F4A7C15ull));  // sparse words
    }
    return v;
}
std::string hex(std::uint64_t x) {
    const char* d = "0123456789ABCDEF";
    std::string s = "0x";
    for (int i = 60; i >= 0; i -= 4) s += d[(x >> i) & 0xFu];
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
// The first branch or loop keyword in `code`, or "" when it has none.
std::string first_branch(const std::string& code) {
    for (const char* w : {"if", "else", "for", "while", "do", "switch", "goto"})
        if (!::zth::find_word(code, w).empty()) return w;
    if (code.find('?') != std::string::npos) return "?:";
    return "";
}
}  // namespace

// ================================================ Works =======================================================
ZTH_TEST("works", "popcount_loop counts the 1 bits of every 16-bit value and more (checked against std::popcount)") {
    ZTH_EXPECT_EQ(popcount_loop(0u), 0);
    ZTH_EXPECT_EQ(popcount_loop(0b1011'0110u), 5);
    ZTH_EXPECT_EQ(popcount_loop(0xFFFFFFFFu), 32);
    for (std::uint32_t x : sample32())
        if (popcount_loop(x) != std::popcount(x)) return ::zth::fail("popcount_loop(" + hex(x) + ") = " + std::to_string(popcount_loop(x)) + ", expected " + std::to_string(std::popcount(x)));
}
ZTH_TEST("works", "make_byte_counts gives the count of every byte value") {
    const auto t = make_byte_counts();
    for (unsigned i = 0; i < 256; ++i)
        if (t[i] != std::popcount(i)) return ::zth::fail("entry " + std::to_string(i) + " is " + std::to_string(t[i]) + ", expected " + std::to_string(std::popcount(i)));
    ZTH_EXPECT_EQ(int{kByteCounts[0xFF]}, 8);
}
ZTH_TEST("works", "popcount_table adds the counts of all four bytes") {
    ZTH_EXPECT_EQ(popcount_table(0xFF000000u), 8);
    ZTH_EXPECT_EQ(popcount_table(0x00FF0000u), 8);
    ZTH_EXPECT_EQ(popcount_table(0x0000FF00u), 8);
    ZTH_EXPECT_EQ(popcount_table(0xFFFFFFFFu), 32);
    for (std::uint32_t x : sample32())
        if (popcount_table(x) != std::popcount(x)) return ::zth::fail("popcount_table(" + hex(x) + ") = " + std::to_string(popcount_table(x)) + ", expected " + std::to_string(std::popcount(x)));
}
ZTH_TEST("works", "popcount_swar32 on every 16-bit value and more") {
    ZTH_EXPECT_EQ(popcount_swar32(0b1011'0110u), 5);
    ZTH_EXPECT_EQ(popcount_swar32(0xFFFFFFFFu), 32);
    ZTH_EXPECT_EQ(popcount_swar32(0x80000000u), 1);
    for (std::uint32_t x : sample32())
        if (popcount_swar32(x) != std::popcount(x)) return ::zth::fail("popcount_swar32(" + hex(x) + ") = " + std::to_string(popcount_swar32(x)) + ", expected " + std::to_string(std::popcount(x)));
}
ZTH_TEST("works", "popcount_swar64 on 64-bit words, including the high half") {
    ZTH_EXPECT_EQ(popcount_swar64(~0ull), 64);
    ZTH_EXPECT_EQ(popcount_swar64(1ull << 63), 1);
    ZTH_EXPECT_EQ(popcount_swar64(0xFFFFFFFF00000000ull), 32);
    for (std::uint64_t x : sample64())
        if (popcount_swar64(x) != std::popcount(x)) return ::zth::fail("popcount_swar64(" + hex(x) + ") = " + std::to_string(popcount_swar64(x)) + ", expected " + std::to_string(std::popcount(x)));
}
ZTH_TEST("works", "parity is true for an odd number of 1 bits") {
    ZTH_EXPECT_FALSE(parity(0u));
    ZTH_EXPECT_TRUE(parity(1u));
    ZTH_EXPECT_TRUE(parity(0b1011u));
    ZTH_EXPECT_FALSE(parity(0b1001u));
    ZTH_EXPECT_TRUE(parity(0x80000000u));
    for (std::uint32_t x : sample32())
        if (parity(x) != ((std::popcount(x) & 1) == 1)) return ::zth::fail("parity(" + hex(x) + ") is wrong");
}
ZTH_TEST("works", "hamming_distance counts the positions where two 64-bit words differ") {
    ZTH_EXPECT_EQ(hamming_distance(0ull, 0ull), 0);
    ZTH_EXPECT_EQ(hamming_distance(0b1011ull, 0b1001ull), 1);
    ZTH_EXPECT_EQ(hamming_distance(0ull, ~0ull), 64);
    const auto v = sample64();
    for (std::size_t i = 1; i < v.size(); ++i)
        if (hamming_distance(v[i - 1], v[i]) != std::popcount(v[i - 1] ^ v[i])) return ::zth::fail("hamming_distance(" + hex(v[i - 1]) + ", " + hex(v[i]) + ") is wrong");
}
ZTH_TEST("works", "every counter can be used in a constant expression") {
    constexpr int a = popcount_loop(0xF0u) + popcount_table(0xF00u) + popcount_swar32(0xF000u) + popcount_swar64(0xF0000ull << 32);
    constexpr bool p = parity(7u);
    constexpr int h = hamming_distance(0xFFull, 0x0Full);
    constexpr auto t = make_byte_counts();
    ZTH_EXPECT_EQ(a, 16);
    ZTH_EXPECT_TRUE(p);
    ZTH_EXPECT_EQ(h, 4);
    ZTH_EXPECT_EQ(int{t[0x7F]}, 7);
}

// ================================================ Robust ======================================================
ZTH_TEST("robust", "the high bits are counted: single bits in every position") {
    for (unsigned k = 0; k < 32; ++k) {
        const std::uint32_t b = std::uint32_t{1} << k;
        if (popcount_loop(b) != 1 || popcount_table(b) != 1 || popcount_swar32(b) != 1 || !parity(b)) return ::zth::fail("a word with only bit " + std::to_string(k) + " set is miscounted");
        if (popcount_table(~b) != 31 || popcount_swar32(~b) != 31 || !parity(~b)) return ::zth::fail("a word with all bits but bit " + std::to_string(k) + " is miscounted");
    }
    for (unsigned k = 0; k < 64; ++k)
        if (popcount_swar64(1ull << k) != 1 || popcount_swar64(~(1ull << k)) != 63) return ::zth::fail("popcount_swar64 miscounts around bit " + std::to_string(k));
}
ZTH_TEST("robust", "dense words: the per-byte sums never overflow into the next byte") {
    ZTH_EXPECT_EQ(popcount_swar32(0xFFFFFFFFu), 32);
    ZTH_EXPECT_EQ(popcount_swar32(0xFEFFFFFFu), 31);
    ZTH_EXPECT_EQ(popcount_swar64(~0ull), 64);
    ZTH_EXPECT_EQ(popcount_swar64(0x7FFFFFFFFFFFFFFFull), 63);
    ZTH_EXPECT_EQ(popcount_swar64(0xFFFFFFFFFFFFFF00ull), 56);
}
ZTH_TEST("robust", "parity of words that differ only in the high half") {
    ZTH_EXPECT_TRUE(parity(0x00010000u));
    ZTH_EXPECT_TRUE(parity(0x01000000u));
    ZTH_EXPECT_FALSE(parity(0x01010000u));
    ZTH_EXPECT_TRUE(parity(0xFFFF0001u));
}

// ================================================ Fast ========================================================
ZTH_TEST("fast", "the table, SWAR, parity and Hamming functions have no loops and no branches") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    for (const char* f : {"popcount_table", "popcount_swar32", "popcount_swar64", "parity", "hamming_distance"}) {
        const std::string body = body_of(code, f);
        if (body.empty()) return ::zth::fail(std::string("could not find the definition of ") + f);
        const std::string b = first_branch(body);
        if (!b.empty()) return ::zth::fail(std::string(f) + " uses `" + b + "`");
    }
}
ZTH_TEST("fast", "the byte table is built once, at compile time (kByteCounts is a constexpr variable)") {
    constexpr int at_compile_time = kByteCounts[0xAA] + kByteCounts[0x01];
    ZTH_EXPECT_EQ(at_compile_time, 5);
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    ZTH_EXPECT_TRUE(::zth::find_word(body_of(code, "popcount_table"), "make_byte_counts").empty());
}

// ================================================ Clean =======================================================
ZTH_TEST("clean", "written by hand: no <bit>, no <bitset>, no compiler builtins") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    for (const char* header : {"<bit>", "<bitset>"}) ZTH_EXPECT_TRUE(code.find(header) == std::string::npos);
    ZTH_EXPECT_TRUE(code.find("__builtin") == std::string::npos);
    for (const char* word : {"bitset", "popcount", "has_single_bit"}) ZTH_EXPECT_TRUE(::zth::find_word(code, word).empty());
}
ZTH_TEST("clean", "hamming_distance reuses a counter instead of counting again") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    const std::string body = body_of(code, "hamming_distance");
    bool calls = false;
    for (const char* f : {"popcount_loop", "popcount_table", "popcount_swar32", "popcount_swar64"}) calls = calls || !::zth::find_word(body, f).empty();
    ZTH_EXPECT_TRUE(calls);
}
