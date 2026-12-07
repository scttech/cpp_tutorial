#include <cstddef>
#include <optional>
#include <string>

#include "brackets.hpp"
#include "zth_test.hpp"

using interview::balanced;
using interview::first_error;
using interview::max_depth;

static bool error_at(std::string_view s, std::size_t i) {
    const auto e = first_error(s);
    return e && *e == i;
}

// ---- Works ---------------------------------------------------------------------------------------
ZTH_TEST("works", "balanced strings: (), ([]{}), {[()()]}") {
    ZTH_EXPECT_TRUE(balanced("()"));
    ZTH_EXPECT_TRUE(balanced("([]{})"));
    ZTH_EXPECT_TRUE(balanced("{[()()]}"));
}
ZTH_TEST("works", "unbalanced strings: (, ), (], ([)]") {
    ZTH_EXPECT_FALSE(balanced("("));
    ZTH_EXPECT_FALSE(balanced(")"));
    ZTH_EXPECT_FALSE(balanced("(]"));
    ZTH_EXPECT_FALSE(balanced("([)]"));
}
ZTH_TEST("works", "first_error is nullopt for a balanced string and points at a wrong closer") {
    ZTH_EXPECT_FALSE(first_error("{[]}").has_value());
    ZTH_EXPECT_TRUE(error_at("(]", 1));
    ZTH_EXPECT_TRUE(error_at("([)]", 2));
}
ZTH_TEST("works", "max_depth counts the deepest nesting") {
    ZTH_EXPECT_EQ(max_depth("()"), 1);
    ZTH_EXPECT_EQ(max_depth("a(b[c])"), 2);
    ZTH_EXPECT_EQ(max_depth("()()()"), 1);
    ZTH_EXPECT_EQ(max_depth("{[(x)]}"), 3);
}

// ---- Robust --------------------------------------------------------------------------------------
ZTH_TEST("robust", "the empty string and text without brackets are balanced, depth 0") {
    ZTH_EXPECT_TRUE(balanced(""));
    ZTH_EXPECT_TRUE(balanced("hello, world"));
    ZTH_EXPECT_EQ(max_depth(""), 0);
    ZTH_EXPECT_EQ(max_depth("no brackets"), 0);
}
ZTH_TEST("robust", "other characters are ignored: code-like text") {
    ZTH_EXPECT_TRUE(balanced("f(a[i], {1, 2}) + g()"));
    ZTH_EXPECT_TRUE(error_at("if (x < y]) {", 9));
}
ZTH_TEST("robust", "a closer with nothing open is an error at its position") {
    ZTH_EXPECT_TRUE(error_at(")(", 0));
    ZTH_EXPECT_TRUE(error_at("()]", 2));
    ZTH_EXPECT_TRUE(error_at("ab}", 2));
}
ZTH_TEST("robust", "openers left open: the error is the EARLIEST unclosed opener") {
    ZTH_EXPECT_TRUE(error_at("(", 0));
    ZTH_EXPECT_TRUE(error_at("((x)", 0));
    ZTH_EXPECT_TRUE(error_at("()[{", 2));
    ZTH_EXPECT_TRUE(error_at("x{(()", 1));
}
ZTH_TEST("robust", "a wrong closer is reported before any leftover opener") {
    ZTH_EXPECT_TRUE(error_at("((]", 2));
}
ZTH_TEST("robust", "counts that match are not enough: the order must nest") {
    ZTH_EXPECT_FALSE(balanced("[(])"));
    ZTH_EXPECT_FALSE(balanced("}{"));
    ZTH_EXPECT_EQ(max_depth("([)]"), -1);
    ZTH_EXPECT_EQ(max_depth(")("), -1);
}

// ---- Fast ----------------------------------------------------------------------------------------
ZTH_TEST("fast", "a million nested pairs: balanced, depth 1,000,000 (no recursion, no repeated passes)") {
    std::string s(1'000'000, '(');
    s += std::string(1'000'000, ')');
    ZTH_EXPECT_TRUE(balanced(s));
    ZTH_EXPECT_EQ(max_depth(s), 1'000'000);
    s[1'500'000] = ']';
    ZTH_EXPECT_TRUE(error_at(s, 1'500'000));
}
ZTH_TEST("fast", "two million characters of mixed pairs, with one opener left open at the start") {
    std::string s = "{";
    for (int i = 0; i < 333'333; ++i) s += "([])";
    s += std::string(500'000, '[') + std::string(500'000, ']');
    ZTH_EXPECT_TRUE(error_at(s, 0));
    ZTH_EXPECT_EQ(max_depth(s), -1);
}
