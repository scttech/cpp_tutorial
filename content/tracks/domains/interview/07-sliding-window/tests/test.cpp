#include <climits>
#include <cstddef>
#include <optional>
#include <random>
#include <string>
#include <vector>

#include "window.hpp"
#include "zth_test.hpp"

using interview::longest_unique;
using interview::max_window_sum;
using interview::shortest_at_least;
using V = std::vector<int>;

static bool sum_is(std::optional<long long> got, long long want) { return got && *got == want; }

// ---- Works ---------------------------------------------------------------------------------------
ZTH_TEST("works", "longest_unique: abcabcbb -> 3, bbbbb -> 1, pwwkew -> 3") {
    ZTH_EXPECT_EQ(longest_unique("abcabcbb"), std::size_t{3});
    ZTH_EXPECT_EQ(longest_unique("bbbbb"), std::size_t{1});
    ZTH_EXPECT_EQ(longest_unique("pwwkew"), std::size_t{3});
}
ZTH_TEST("works", "max_window_sum of 3 consecutive elements") {
    ZTH_EXPECT_TRUE(sum_is(max_window_sum({3, -1, 4, 1, 5, -9, 2, 6}, 3), 10));
    ZTH_EXPECT_TRUE(sum_is(max_window_sum({1, 2, 3, 4}, 2), 7));
}
ZTH_TEST("works", "shortest_at_least: {2, 3, 1, 2, 4, 3} with target 7 -> 2 (4 + 3)") {
    ZTH_EXPECT_EQ(shortest_at_least({2, 3, 1, 2, 4, 3}, 7), std::size_t{2});
}

// ---- Robust --------------------------------------------------------------------------------------
ZTH_TEST("robust", "longest_unique of empty, one character, all different") {
    ZTH_EXPECT_EQ(longest_unique(""), std::size_t{0});
    ZTH_EXPECT_EQ(longest_unique("x"), std::size_t{1});
    ZTH_EXPECT_EQ(longest_unique("abcdefg"), std::size_t{7});
}
ZTH_TEST("robust", "longest_unique: the left edge never moves backwards (abba -> 2, tmmzuxt -> 5)") {
    ZTH_EXPECT_EQ(longest_unique("abba"), std::size_t{2});
    ZTH_EXPECT_EQ(longest_unique("tmmzuxt"), std::size_t{5});
    ZTH_EXPECT_EQ(longest_unique("dvdf"), std::size_t{3});
}
ZTH_TEST("robust", "longest_unique counts bytes above 127 (UTF-8) correctly") {
    ZTH_EXPECT_EQ(longest_unique("caf\xC3\xA9\xC3\xA9"), std::size_t{5});   // c a f C3 A9, then C3 repeats
    ZTH_EXPECT_EQ(longest_unique(std::string("\xFF\x01\xFF\x02", 4)), std::size_t{3});
    ZTH_EXPECT_EQ(longest_unique("AC\xC3\xE9"), std::size_t{4});  // byte 0xC3 is not the letter C (0x43)
}
ZTH_TEST("robust", "longest_unique agrees with brute force on 300 random strings") {
    std::mt19937 rng(9);
    for (int round = 0; round < 300; ++round) {
        std::string s(rng() % 20, 'a');
        for (char& c : s) c = static_cast<char>('a' + rng() % 5);
        std::size_t want = 0;
        for (std::size_t i = 0; i < s.size(); ++i) {
            bool seen[256] = {};
            for (std::size_t j = i; j < s.size() && !seen[static_cast<unsigned char>(s[j])]; ++j) {
                seen[static_cast<unsigned char>(s[j])] = true;
                want = std::max(want, j - i + 1);
            }
        }
        ZTH_EXPECT_EQ(longest_unique(s), want);
    }
}
ZTH_TEST("robust", "max_window_sum: k of 0 or larger than the input gives nullopt; k equal to the size is the total") {
    ZTH_EXPECT_FALSE(max_window_sum({1, 2, 3}, 0).has_value());
    ZTH_EXPECT_FALSE(max_window_sum({1, 2, 3}, 4).has_value());
    ZTH_EXPECT_FALSE(max_window_sum({}, 1).has_value());
    ZTH_EXPECT_TRUE(sum_is(max_window_sum({1, 2, 3}, 3), 6));
}
ZTH_TEST("robust", "max_window_sum with all negative numbers, and sums beyond int") {
    ZTH_EXPECT_TRUE(sum_is(max_window_sum({-5, -2, -8, -1}, 2), -7));
    ZTH_EXPECT_TRUE(sum_is(max_window_sum({INT_MAX, INT_MAX, 1}, 2), 2LL * INT_MAX));
    ZTH_EXPECT_TRUE(sum_is(max_window_sum({INT_MIN, INT_MIN, INT_MAX}, 2), static_cast<long long>(INT_MIN) + INT_MAX));
}
ZTH_TEST("robust", "shortest_at_least: none reaches the target, one element is enough, the whole array") {
    ZTH_EXPECT_EQ(shortest_at_least({1, 1, 1}, 4), std::size_t{0});
    ZTH_EXPECT_EQ(shortest_at_least({}, 1), std::size_t{0});
    ZTH_EXPECT_EQ(shortest_at_least({1, 9, 1}, 5), std::size_t{1});
    ZTH_EXPECT_EQ(shortest_at_least({1, 2, 3}, 6), std::size_t{3});
}
ZTH_TEST("robust", "shortest_at_least shrinks several steps at once when a big element arrives") {
    ZTH_EXPECT_EQ(shortest_at_least({1, 1, 1, 1, 1, 100}, 100), std::size_t{1});
    ZTH_EXPECT_EQ(shortest_at_least({1, 1, 1, 1, 50, 50}, 100), std::size_t{2});
}
ZTH_TEST("robust", "shortest_at_least with a target beyond int") {
    ZTH_EXPECT_EQ(shortest_at_least({INT_MAX, INT_MAX, INT_MAX}, 3LL * INT_MAX), std::size_t{3});
    ZTH_EXPECT_EQ(shortest_at_least({INT_MAX, INT_MAX}, 3LL * INT_MAX), std::size_t{0});
}

// ---- Fast ----------------------------------------------------------------------------------------
ZTH_TEST("fast", "longest_unique on two million characters") {
    std::string s;
    s.reserve(2'000'000);
    while (s.size() < 2'000'000)
        for (int c = 0; c < 200 && s.size() < 2'000'000; ++c) s += static_cast<char>(c + 30);
    ZTH_EXPECT_EQ(longest_unique(s), std::size_t{200});
}
ZTH_TEST("fast", "max_window_sum over two million numbers with a window of a million") {
    V v(2'000'000);
    for (std::size_t i = 0; i < v.size(); ++i) v[i] = static_cast<int>(i % 1000);
    v[1'999'999] = 5'000'000;
    const auto best = max_window_sum(v, 1'000'000);
    ZTH_EXPECT_TRUE(best.has_value() && *best > 5'000'000'00LL);
}
ZTH_TEST("fast", "shortest_at_least over two million ones with a target of a million") {
    const V v(2'000'000, 1);
    ZTH_EXPECT_EQ(shortest_at_least(v, 1'000'000), std::size_t{1'000'000});
}
