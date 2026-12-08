#include <algorithm>
#include <climits>
#include <cstdint>
#include <cstdlib>
#include <numeric>
#include <string>
#include <vector>

#include "bits.hpp"
#include "zth_test.hpp"

using namespace bits;

namespace {
// Edges (INT_MIN, INT_MAX, 0, +-1, +-2^k and their neighbours) and pseudo-random values of every size.
std::vector<std::int32_t> sample() {
    std::vector<std::int32_t> v = {INT_MIN, INT_MIN + 1, INT_MIN + 2, -2, -1, 0, 1, 2, INT_MAX - 1, INT_MAX};
    for (unsigned k = 0; k < 31; ++k) {
        const std::int32_t p = std::int32_t{1} << k;
        v.insert(v.end(), {p, p - 1, p + 1, -p, -p + 1, -p - 1});
    }
    ::zth::Lcg rng(4);
    for (int i = 0; i < 300; ++i) v.push_back(static_cast<std::int32_t>(((rng.next() << 1) ^ rng.next()) >> rng.below(32)));
    for (int i = 0; i < 300; ++i) v.push_back(static_cast<std::int32_t>((rng.next() << 1) ^ rng.next()));
    return v;
}
std::string s(std::int64_t x) { return std::to_string(x); }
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
ZTH_TEST("works", "sign is -1, 0 or +1") {
    ZTH_EXPECT_EQ(sign(-42), -1);
    ZTH_EXPECT_EQ(sign(0), 0);
    ZTH_EXPECT_EQ(sign(42), 1);
    for (std::int32_t x : sample())
        if (sign(x) != (x < 0 ? -1 : x > 0 ? 1 : 0)) return ::zth::fail("sign(" + s(x) + ") = " + s(sign(x)));
}
ZTH_TEST("works", "magnitude is |x| as an unsigned number (checked against std::abs on 64 bits)") {
    ZTH_EXPECT_EQ(magnitude(-5), 5u);
    ZTH_EXPECT_EQ(magnitude(5), 5u);
    ZTH_EXPECT_EQ(magnitude(0), 0u);
    for (std::int32_t x : sample())
        if (x != INT_MIN && magnitude(x) != static_cast<std::uint32_t>(std::llabs(x))) return ::zth::fail("magnitude(" + s(x) + ") = " + s(magnitude(x)));
}
ZTH_TEST("works", "min_of and max_of agree with std::min and std::max") {
    ZTH_EXPECT_EQ(min_of(3, 7), 3);
    ZTH_EXPECT_EQ(max_of(3, 7), 7);
    ZTH_EXPECT_EQ(min_of(-3, -7), -7);
    ZTH_EXPECT_EQ(max_of(5, 5), 5);
    const auto v = sample();
    for (std::size_t i = 0; i < v.size(); i += 3)
        for (std::size_t j = 0; j < v.size(); j += 5) {
            if (min_of(v[i], v[j]) != std::min(v[i], v[j])) return ::zth::fail("min_of(" + s(v[i]) + ", " + s(v[j]) + ") = " + s(min_of(v[i], v[j])));
            if (max_of(v[i], v[j]) != std::max(v[i], v[j])) return ::zth::fail("max_of(" + s(v[i]) + ", " + s(v[j]) + ") = " + s(max_of(v[i], v[j])));
        }
}
ZTH_TEST("works", "opposite_signs: exactly one of the two is negative") {
    ZTH_EXPECT_TRUE(opposite_signs(-1, 1));
    ZTH_EXPECT_FALSE(opposite_signs(-1, -1));
    ZTH_EXPECT_FALSE(opposite_signs(0, 5));
    ZTH_EXPECT_TRUE(opposite_signs(0, -5));
    const auto v = sample();
    for (std::size_t i = 0; i < v.size(); i += 3)
        for (std::size_t j = 0; j < v.size(); j += 5)
            if (opposite_signs(v[i], v[j]) != ((v[i] < 0) != (v[j] < 0))) return ::zth::fail("opposite_signs(" + s(v[i]) + ", " + s(v[j]) + ") is wrong");
}
ZTH_TEST("works", "negate_if negates only when asked") {
    ZTH_EXPECT_EQ(negate_if(5, true), -5);
    ZTH_EXPECT_EQ(negate_if(5, false), 5);
    ZTH_EXPECT_EQ(negate_if(-5, true), 5);
    for (std::int32_t x : sample()) {
        if (negate_if(x, false) != x) return ::zth::fail("negate_if(" + s(x) + ", false) = " + s(negate_if(x, false)));
        if (x != INT_MIN && negate_if(x, true) != -x) return ::zth::fail("negate_if(" + s(x) + ", true) = " + s(negate_if(x, true)));
    }
}
ZTH_TEST("works", "sign_extend reads the low bits as a two's complement number, for every width") {
    ZTH_EXPECT_EQ(sign_extend(0b1110u, 4), -2);
    ZTH_EXPECT_EQ(sign_extend(0b0110u, 4), 6);
    ZTH_EXPECT_EQ(sign_extend(0b1000u, 4), -8);
    ZTH_EXPECT_EQ(sign_extend(0x7FFu, 12), 2047);
    ZTH_EXPECT_EQ(sign_extend(0x800u, 12), -2048);
    ZTH_EXPECT_EQ(sign_extend(1u, 1), -1);
    ::zth::Lcg rng(12);
    for (unsigned width = 1; width < 32; ++width)
        for (int i = 0; i < 400; ++i) {
            const std::uint32_t v = (rng.next() << 1) ^ rng.next();
            const std::int64_t field = v & ((std::int64_t{1} << width) - 1);
            const std::int64_t expected = field >= (std::int64_t{1} << (width - 1)) ? field - (std::int64_t{1} << width) : field;
            if (sign_extend(v, width) != expected) return ::zth::fail("sign_extend(" + s(v) + ", " + s(width) + ") = " + s(sign_extend(v, width)) + ", expected " + s(expected));
        }
}
ZTH_TEST("works", "average_floor is floor((a + b) / 2), even when a + b does not fit in 32 bits") {
    ZTH_EXPECT_EQ(average_floor(4u, 7u), 5u);
    ZTH_EXPECT_EQ(average_floor(0xFFFFFFFFu, 0xFFFFFFFFu), 0xFFFFFFFFu);
    ZTH_EXPECT_EQ(average_floor(4000000000u, 3000000000u), 3500000000u);
    ::zth::Lcg rng(9);
    for (int i = 0; i < 20000; ++i) {
        const std::uint32_t a = (rng.next() << 1) ^ rng.next(), b = (rng.next() << 1) ^ rng.next();
        const auto expected = static_cast<std::uint32_t>((std::uint64_t{a} + b) / 2);
        if (average_floor(a, b) != expected) return ::zth::fail("average_floor(" + s(a) + ", " + s(b) + ") = " + s(average_floor(a, b)));
        if (average_floor(std::min(a, b), std::max(a, b)) != std::midpoint(std::min(a, b), std::max(a, b))) return ::zth::fail("average_floor disagrees with std::midpoint for a <= b");
    }
}
ZTH_TEST("works", "add_overflows tells whether the int32_t sum would overflow") {
    ZTH_EXPECT_TRUE(add_overflows(INT_MAX, 1));
    ZTH_EXPECT_TRUE(add_overflows(INT_MIN, -1));
    ZTH_EXPECT_FALSE(add_overflows(INT_MAX, 0));
    ZTH_EXPECT_FALSE(add_overflows(INT_MAX, INT_MIN));
    ZTH_EXPECT_FALSE(add_overflows(-5, 7));
    const auto v = sample();
    for (std::size_t i = 0; i < v.size(); i += 3)
        for (std::size_t j = 0; j < v.size(); j += 5) {
            const std::int64_t sum = std::int64_t{v[i]} + v[j];
            if (add_overflows(v[i], v[j]) != (sum > INT_MAX || sum < INT_MIN)) return ::zth::fail("add_overflows(" + s(v[i]) + ", " + s(v[j]) + ") is wrong");
        }
}
ZTH_TEST("works", "every function can be used in a constant expression") {
    constexpr int a = sign(-9) + min_of(2, 3) + max_of(2, 3) + negate_if(4, true) + sign_extend(0xFu, 4);
    constexpr std::uint32_t b = magnitude(-10) + average_floor(10u, 20u);
    constexpr bool c = opposite_signs(-1, 1) && !add_overflows(1, 2);
    ZTH_EXPECT_EQ(a, -1 + 2 + 3 - 4 - 1);
    ZTH_EXPECT_EQ(b, 25u);
    ZTH_EXPECT_TRUE(c);
}

// ================================================ Robust ======================================================
ZTH_TEST("robust", "INT_MIN: magnitude is 2147483648, and min, max and sign handle it (no undefined behavior)") {
    ZTH_EXPECT_EQ(magnitude(INT_MIN), 2147483648u);
    ZTH_EXPECT_EQ(magnitude(INT_MIN + 1), 2147483647u);
    ZTH_EXPECT_EQ(magnitude(INT_MAX), 2147483647u);
    ZTH_EXPECT_EQ(min_of(INT_MIN, INT_MAX), INT_MIN);
    ZTH_EXPECT_EQ(max_of(INT_MIN, INT_MAX), INT_MAX);
    ZTH_EXPECT_EQ(sign(INT_MIN), -1);
    ZTH_EXPECT_EQ(negate_if(INT_MIN, false), INT_MIN);
    ZTH_EXPECT_EQ(negate_if(INT_MAX, true), -INT_MAX);
}
ZTH_TEST("robust", "sign_extend at width 32 and with junk above the field") {
    ZTH_EXPECT_EQ(sign_extend(0xFFFFFFFFu, 32), -1);
    ZTH_EXPECT_EQ(sign_extend(0x80000000u, 32), INT_MIN);
    ZTH_EXPECT_EQ(sign_extend(0x7FFFFFFFu, 32), INT_MAX);
    ZTH_EXPECT_EQ(sign_extend(0xABCD0005u, 4), 5);
    ZTH_EXPECT_EQ(sign_extend(0xFFFF000Du, 4), -3);
    ZTH_EXPECT_EQ(sign_extend(0xF000u, 12), 0);
    ZTH_EXPECT_EQ(sign_extend(0xC0000000u, 31), -1073741824);
}
ZTH_TEST("robust", "add_overflows at every edge, without overflowing itself") {
    ZTH_EXPECT_TRUE(add_overflows(INT_MIN, INT_MIN));
    ZTH_EXPECT_TRUE(add_overflows(INT_MAX, INT_MAX));
    ZTH_EXPECT_FALSE(add_overflows(INT_MIN, 0));
    ZTH_EXPECT_FALSE(add_overflows(INT_MIN, INT_MAX));
    ZTH_EXPECT_FALSE(add_overflows(INT_MAX - 1, 1));
    ZTH_EXPECT_TRUE(add_overflows(INT_MAX - 1, 2));
    ZTH_EXPECT_FALSE(add_overflows(INT_MIN + 1, -1));
    ZTH_EXPECT_TRUE(add_overflows(INT_MIN + 1, -2));
}
ZTH_TEST("robust", "average_floor at the top of the range") {
    ZTH_EXPECT_EQ(average_floor(0xFFFFFFFFu, 0xFFFFFFFEu), 0xFFFFFFFEu);
    ZTH_EXPECT_EQ(average_floor(0xFFFFFFFFu, 0u), 0x7FFFFFFFu);
    ZTH_EXPECT_EQ(average_floor(0x80000000u, 0x80000000u), 0x80000000u);
    ZTH_EXPECT_EQ(average_floor(1u, 0u), 0u);
}

// ================================================ Fast ========================================================
ZTH_TEST("fast", "every function is branch-free (no if, ?:, switch, loops)") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    for (const char* f : {"sign", "magnitude", "min_of", "max_of", "opposite_signs", "negate_if", "sign_extend", "average_floor", "add_overflows"}) {
        const std::string body = body_of(code, f);
        if (body.empty()) return ::zth::fail(std::string("could not find the definition of ") + f);
        const std::string b = first_branch(body);
        if (!b.empty()) return ::zth::fail(std::string(f) + " uses `" + b + "`");
    }
}

// ================================================ Clean =======================================================
ZTH_TEST("clean", "written by hand: no std::min, std::max, std::abs, std::midpoint or their headers") {
    const std::string code = ::zth::strip_comments_and_literals(::zth::read_file("bits.hpp"));
    for (const char* header : {"<algorithm>", "<cstdlib>", "<cmath>", "<numeric>", "<bit>"}) ZTH_EXPECT_TRUE(code.find(header) == std::string::npos);
    ZTH_EXPECT_TRUE(code.find("__builtin") == std::string::npos);
    for (const char* word : {"min", "max", "abs", "llabs", "midpoint", "clamp"}) ZTH_EXPECT_TRUE(::zth::find_word(code, word).empty());
}
ZTH_TEST("clean", "add_overflows does not widen to 64 bits (the point is to detect overflow in the type you have)") {
    const std::string body = body_of(::zth::strip_comments_and_literals(::zth::read_file("bits.hpp")), "add_overflows");
    for (const char* word : {"int64_t", "uint64_t", "long"}) ZTH_EXPECT_TRUE(::zth::find_word(body, word).empty());
}
