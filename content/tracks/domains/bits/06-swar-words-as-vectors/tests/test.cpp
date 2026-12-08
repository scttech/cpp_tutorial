#include <algorithm>
#include <bit>
#include <cstdint>
#include <cstring>
#include <string>
#include <string_view>
#include <vector>

#include "bits.hpp"
#include "zth_test.hpp"

using namespace bits;

namespace {
std::uint8_t byte_of(std::uint64_t v, int i) { return static_cast<std::uint8_t>(v >> (8 * i)); }
// Words with planted zero bytes, small bytes, 0x80 bytes and 0x01 bytes (the cases that trip the borrow trick).
std::vector<std::uint64_t> sample() {
    std::vector<std::uint64_t> v = {0ull, ~0ull, kOnes, kHighs, kLows7, 0x0100ull, 0x0000000000000100ull | 0xFFFFFFFFFFFF0000ull, 0x8000000000000000ull, 0x00FFFFFFFFFFFFFFull, 0x0101010101010100ull};
    ::zth::Lcg rng(66);
    const std::uint8_t interesting[] = {0x00, 0x01, 0x02, 0x7F, 0x80, 0x81, 0xFE, 0xFF, 0x20, 0x2C};
    for (int i = 0; i < 20000; ++i) {
        std::uint64_t w = 0;
        for (int b = 0; b < 8; ++b) {
            const std::uint64_t byte = rng.below(3) == 0 ? interesting[rng.below(10)] : rng.below(256);
            w |= byte << (8 * b);
        }
        v.push_back(w);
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
std::string first_branch(const std::string& code) {
    for (const char* w : {"if", "else", "for", "while", "do", "switch", "goto"})
        if (!::zth::find_word(code, w).empty()) return w;
    if (code.find('?') != std::string::npos) return "?:";
    return "";
}
}  // namespace

// ================================================ Works =======================================================
ZTH_TEST("works", "has_zero_byte and zero_bytes find the zero bytes of a word") {
    ZTH_EXPECT_FALSE(has_zero_byte(~0ull));
    ZTH_EXPECT_TRUE(has_zero_byte(0ull));
    ZTH_EXPECT_TRUE(has_zero_byte(0xFFFFFF00FFFFFFFFull));
    ZTH_EXPECT_FALSE(has_zero_byte(kOnes));
    ZTH_EXPECT_EQ(zero_bytes(0xFFFFFF00FFFFFFFFull), 0x0000008000000000ull);
    ZTH_EXPECT_EQ(zero_bytes(0ull), kHighs);
    for (std::uint64_t w : sample()) {
        std::uint64_t expected = 0;
        for (int i = 0; i < 8; ++i) expected |= byte_of(w, i) == 0 ? 0x80ull << (8 * i) : 0;
        if (has_zero_byte(w) != (expected != 0)) return ::zth::fail("has_zero_byte(" + hex(w) + ") is wrong");
        if (zero_bytes(w) != expected) return ::zth::fail("zero_bytes(" + hex(w) + ") = " + hex(zero_bytes(w)) + ", expected " + hex(expected));
    }
}
ZTH_TEST("works", "zero_bytes is exact: a 0x01 byte above a zero byte is not flagged (the borrow trap)") {
    ZTH_EXPECT_EQ(zero_bytes(0x0100ull | 0xFFFFFFFFFFFF0000ull), 0x0000000000000080ull);
    ZTH_EXPECT_EQ(zero_bytes(0x0101010101010100ull), 0x0000000000000080ull);
    ZTH_EXPECT_EQ(zero_bytes(0x8080808080808080ull), 0ull);
}
ZTH_TEST("works", "has_byte and count_byte for every byte value") {
    ZTH_EXPECT_TRUE(has_byte(0x0011223344556677ull, 0x44));
    ZTH_EXPECT_FALSE(has_byte(0x0011223344556677ull, 0x45));
    ZTH_EXPECT_EQ(count_byte(0x2C2C00002C000000ull, 0x2C), 3);
    const auto v = sample();
    for (std::size_t k = 0; k < v.size(); k += 97)
        for (int b = 0; b < 256; ++b) {
            int n = 0;
            for (int i = 0; i < 8; ++i) n += byte_of(v[k], i) == b;
            if (has_byte(v[k], static_cast<std::uint8_t>(b)) != (n > 0)) return ::zth::fail("has_byte(" + hex(v[k]) + ", " + std::to_string(b) + ") is wrong");
            if (count_byte(v[k], static_cast<std::uint8_t>(b)) != n) return ::zth::fail("count_byte(" + hex(v[k]) + ", " + std::to_string(b) + ") = " + std::to_string(count_byte(v[k], static_cast<std::uint8_t>(b))) + ", expected " + std::to_string(n));
        }
}
ZTH_TEST("works", "first_zero_byte gives the lowest zero byte, or 8") {
    ZTH_EXPECT_EQ(first_zero_byte(~0ull), 8);
    ZTH_EXPECT_EQ(first_zero_byte(0ull), 0);
    ZTH_EXPECT_EQ(first_zero_byte(0xFF00FFFFFFFFFFFFull), 6);
    ZTH_EXPECT_EQ(first_zero_byte(0x0100ull | 0xFFFFFFFFFFFF0000ull), 0);
    for (std::uint64_t w : sample()) {
        int expected = 8;
        for (int i = 7; i >= 0; --i)
            if (byte_of(w, i) == 0) expected = i;
        if (first_zero_byte(w) != expected) return ::zth::fail("first_zero_byte(" + hex(w) + ") = " + std::to_string(first_zero_byte(w)) + ", expected " + std::to_string(expected));
    }
}
ZTH_TEST("works", "has_less tells whether any byte is below n, for n from 0 to 128") {
    ZTH_EXPECT_TRUE(has_less(0x4142431F44454647ull, 0x20));
    ZTH_EXPECT_FALSE(has_less(0x4142432044454647ull, 0x20));
    ZTH_EXPECT_FALSE(has_less(0ull, 0));
    const auto v = sample();
    for (std::size_t k = 0; k < v.size(); k += 13)
        for (int n = 0; n <= 128; ++n) {
            bool expected = false;
            for (int i = 0; i < 8; ++i) expected = expected || byte_of(v[k], i) < n;
            if (has_less(v[k], static_cast<std::uint8_t>(n)) != expected) return ::zth::fail("has_less(" + hex(v[k]) + ", " + std::to_string(n) + ") is wrong");
        }
}
ZTH_TEST("works", "load_le64 reads eight bytes with the first one lowest") {
    const char bytes[] = {'\x01', '\x02', '\x03', '\x04', '\x05', '\x06', '\x07', '\x88'};
    ZTH_EXPECT_EQ(load_le64(bytes), 0x8807060504030201ull);
    const char text[] = "ABCDEFGH";
    ZTH_EXPECT_EQ(load_le64(text), 0x4847464544434241ull);
    const char high[] = {'\xFF', '\x80', '\x7F', '\x00', '\xFE', '\x01', '\xC3', '\xA9'};
    ZTH_EXPECT_EQ(load_le64(high), 0xA9C301FE007F80FFull);
}
ZTH_TEST("works", "find_byte agrees with std::string_view::find for every length, position and character") {
    ZTH_EXPECT_EQ(find_byte("hello, world", ','), std::size_t{5});
    ZTH_EXPECT_EQ(find_byte("hello, world", 'z'), std::string_view::npos);
    ZTH_EXPECT_EQ(find_byte("", 'a'), std::string_view::npos);
    ZTH_EXPECT_EQ(find_byte("0123456789abcdef!", '!'), std::size_t{16});
    ::zth::Lcg rng(8);
    for (int len = 0; len < 80; ++len)
        for (int trial = 0; trial < 40; ++trial) {
            std::string s(static_cast<std::size_t>(len), ' ');
            for (char& ch : s) ch = static_cast<char>("abc,\n\x80\xFF\x01"[rng.below(9)]);
            const char c = static_cast<char>("ab,\n\x80\xFF\x01z"[rng.below(8)]);
            const std::string_view sv(s);
            if (find_byte(sv, c) != sv.find(c)) return ::zth::fail("find_byte on a string of length " + std::to_string(len) + " for byte " + std::to_string(static_cast<unsigned char>(c)) + " gives " + std::to_string(find_byte(sv, c)) + ", expected " + std::to_string(sv.find(c)));
        }
}
ZTH_TEST("works", "next_bit_permutation lists every 3-of-8 combination in increasing order") {
    ZTH_EXPECT_EQ(next_bit_permutation(0b0111u), 0b1011u);
    ZTH_EXPECT_EQ(next_bit_permutation(0b1011u), 0b1101u);
    ZTH_EXPECT_EQ(next_bit_permutation(0b1110u), 0b10011u);
    std::vector<std::uint32_t> expected;
    for (std::uint32_t x = 0; x < 256u; ++x)
        if (std::popcount(x) == 3) expected.push_back(x);
    std::uint32_t v = 0b111u;
    for (std::size_t i = 0; i < expected.size(); ++i, v = next_bit_permutation(v))
        if (v != expected[i]) return ::zth::fail("combination " + std::to_string(i) + " is " + std::to_string(v) + ", expected " + std::to_string(expected[i]));
}
ZTH_TEST("works", "next_subset visits every subset of a mask once, from the mask down to 0") {
    ZTH_EXPECT_EQ(next_subset(0b101u, 0b101u), 0b100u);
    ZTH_EXPECT_EQ(next_subset(0b100u, 0b101u), 0b001u);
    ZTH_EXPECT_EQ(next_subset(0b001u, 0b101u), 0u);
    for (std::uint32_t mask : {0b1u, 0b1011u, 0xF0F0u, 0x80000001u, 0x00ABCDEFu & 0x0000FFFFu}) {
        std::vector<std::uint32_t> seen;
        std::uint32_t s = mask;
        for (std::size_t guard = 0; guard <= (std::size_t{1} << std::popcount(mask)); ++guard) {
            seen.push_back(s);
            if (s == 0) break;
            const std::uint32_t next = next_subset(s, mask);
            if (next >= s || (next & ~mask) != 0) return ::zth::fail("next_subset(" + hex(s) + ", " + hex(mask) + ") = " + hex(next));
            s = next;
        }
        if (seen.size() != (std::size_t{1} << std::popcount(mask))) return ::zth::fail("the subsets of " + hex(mask) + " were not all visited");
    }
}
ZTH_TEST("works", "everything can be used in a constant expression, find_byte included") {
    constexpr bool a = has_zero_byte(0xFF00ull) && has_byte(0x41ull, 0x41) && has_less(0x1Full, 0x20);
    constexpr std::uint64_t b = zero_bytes(0xFFFFFFFFFFFF00FFull);
    constexpr int c = count_byte(0x2C2Cull, 0x2C) + first_zero_byte(0xFFull);
    constexpr std::size_t d = find_byte("constexpr all the things", 'h');
    constexpr std::uint32_t e = next_bit_permutation(0b011u) + next_subset(0b110u, 0b110u);
    ZTH_EXPECT_TRUE(a);
    ZTH_EXPECT_EQ(b, 0x8000ull);
    ZTH_EXPECT_EQ(c, 3);
    ZTH_EXPECT_EQ(d, std::size_t{15});
    ZTH_EXPECT_EQ(e, 0b101u + 0b100u);
}

// ================================================ Robust ======================================================
ZTH_TEST("robust", "has_byte and has_less with bytes of 0x80 and above in the word") {
    ZTH_EXPECT_FALSE(has_byte(0x8081828384858687ull, 0x00));
    ZTH_EXPECT_TRUE(has_byte(0x8081828384858687ull, 0x80));
    ZTH_EXPECT_TRUE(has_byte(0xFFFFFFFFFFFFFFFFull, 0xFF));
    ZTH_EXPECT_FALSE(has_less(0x8080808080808080ull, 0x80));
    ZTH_EXPECT_TRUE(has_less(0x807F808080808080ull, 0x80));
    ZTH_EXPECT_FALSE(has_less(0xFFFFFFFFFFFFFFFFull, 0x80));
    ZTH_EXPECT_EQ(count_byte(0ull, 0), 8);
    ZTH_EXPECT_EQ(count_byte(~0ull, 0xFF), 8);
}
ZTH_TEST("robust", "find_byte finds a byte in the last full word, in the tail, and searches for '\\0' and high bytes") {
    const std::string s = std::string("12345678ABCDEFGHxyz") + '\0' + "\xE9";
    const std::string_view sv(s.data(), s.size());
    ZTH_EXPECT_EQ(find_byte(sv, 'H'), std::size_t{15});
    ZTH_EXPECT_EQ(find_byte(sv, 'x'), std::size_t{16});
    ZTH_EXPECT_EQ(find_byte(sv, 'z'), std::size_t{18});
    ZTH_EXPECT_EQ(find_byte(sv, '\0'), std::size_t{19});
    ZTH_EXPECT_EQ(find_byte(sv, '\xE9'), std::size_t{20});
    ZTH_EXPECT_EQ(find_byte(sv.substr(0, 16), 'x'), std::string_view::npos);
    ZTH_EXPECT_EQ(find_byte(sv.substr(3), '8'), std::size_t{4});
}
ZTH_TEST("robust", "find_byte never reads past the end of the view") {
    // The view is a window into a larger buffer full of the byte being searched for: a read past its end would find one.
    const std::string buffer = "abcdefghijk" + std::string(64, '#');
    for (std::size_t len = 0; len <= 11; ++len)
        if (find_byte(std::string_view(buffer.data(), len), '#') != std::string_view::npos) return ::zth::fail("find_byte on the first " + std::to_string(len) + " bytes found a '#' beyond the end");
}
ZTH_TEST("robust", "next_bit_permutation with 2 of 32 bits and with the top bit") {
    std::uint32_t v = 0b11u;
    int count = 1;
    while (v != 0xC0000000u && count < 1000) {
        const std::uint32_t n = next_bit_permutation(v);
        if (n <= v || std::popcount(n) != 2) return ::zth::fail("next_bit_permutation(" + hex(v) + ") = " + hex(n));
        v = n;
        ++count;
    }
    ZTH_EXPECT_EQ(count, 32 * 31 / 2);
    ZTH_EXPECT_EQ(next_bit_permutation(0x40000000u), 0x80000000u);
    ZTH_EXPECT_EQ(next_bit_permutation(0x7FFFFFFFu), 0xBFFFFFFFu);
}

// ================================================ Fast ========================================================
ZTH_TEST("fast", "the word functions have no loops and no branches") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    for (const char* f : {"has_zero_byte", "zero_bytes", "has_byte", "count_byte", "first_zero_byte", "has_less", "next_bit_permutation", "next_subset"}) {
        const std::string body = body_of(code, f);
        if (body.empty()) return ::zth::fail(std::string("could not find the definition of ") + f);
        const std::string b = first_branch(body);
        if (!b.empty()) return ::zth::fail(std::string(f) + " uses `" + b + "`");
    }
}
ZTH_TEST("fast", "find_byte works a word at a time (it loads 8 bytes and uses a word function)") {
    const std::string body = body_of(::zth::strip_comments_and_literals(::zth::read_file("bits.hpp")), "find_byte");
    ZTH_EXPECT_FALSE(::zth::find_word(body, "load_le64").empty());
    bool word_function = false;
    for (const char* f : {"has_zero_byte", "zero_bytes", "has_byte", "first_zero_byte"}) word_function = word_function || !::zth::find_word(body, f).empty();
    ZTH_EXPECT_TRUE(word_function);
}

// ================================================ Clean =======================================================
ZTH_TEST("clean", "no casts that break aliasing, no memchr or string search, no builtins") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    for (const char* word : {"reinterpret_cast", "memchr", "strchr", "strlen", "find", "find_first_of", "union"}) ZTH_EXPECT_TRUE(::zth::find_word(code, word).empty());
    ZTH_EXPECT_TRUE(code.find("__builtin") == std::string::npos);
    ZTH_EXPECT_TRUE(code.find("(const std::uint64_t*)") == std::string::npos && code.find("(std::uint64_t*)") == std::string::npos);
}
ZTH_TEST("clean", "the byte functions reuse each other: has_byte and count_byte are built on the zero-byte tests") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    ZTH_EXPECT_FALSE(::zth::find_word(body_of(code, "has_byte"), "has_zero_byte").empty() && ::zth::find_word(body_of(code, "has_byte"), "zero_bytes").empty());
    ZTH_EXPECT_FALSE(::zth::find_word(body_of(code, "count_byte"), "zero_bytes").empty());
}
