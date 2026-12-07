#include <climits>
#include <cstddef>
#include <optional>
#include <utility>
#include <vector>

#include "two_sum.hpp"
#include "zth_test.hpp"

using interview::count_pairs;
using interview::two_sum;
using P = std::pair<std::size_t, std::size_t>;
using V = std::vector<int>;

static bool is(const std::optional<P>& got, std::size_t i, std::size_t j) { return got && got->first == i && got->second == j; }

// ---- Works ---------------------------------------------------------------------------------------
ZTH_TEST("works", "two_sum finds the pair: {2, 7, 11, 15}, target 9 -> positions 0 and 1") {
    ZTH_EXPECT_TRUE(is(two_sum({2, 7, 11, 15}, 9), 0, 1));
}
ZTH_TEST("works", "two_sum finds a pair that is not at the start") {
    ZTH_EXPECT_TRUE(is(two_sum({7, 2, 11, 15, 4, 5}, 26), 2, 3));
    ZTH_EXPECT_TRUE(is(two_sum({1, 8, 3, 6}, 9), 0, 1));
}
ZTH_TEST("works", "two_sum says there is no pair") {
    ZTH_EXPECT_FALSE(two_sum({1, 2, 4}, 100).has_value());
}
ZTH_TEST("works", "two_sum returns the pair with the smallest second position") {
    // 1+8 (positions 0, 3) and 4+5 (positions 1, 2) both make 9: the scan meets position 2 first
    ZTH_EXPECT_TRUE(is(two_sum({1, 4, 5, 8}, 9), 1, 2));
}
ZTH_TEST("works", "count_pairs counts every pair of positions") {
    ZTH_EXPECT_EQ(count_pairs({1, 5, 7, -1}, 6), 2LL);
    ZTH_EXPECT_EQ(count_pairs({1, 2, 3}, 100), 0LL);
}

// ---- Robust --------------------------------------------------------------------------------------
ZTH_TEST("robust", "empty and one-element arrays have no pair") {
    ZTH_EXPECT_FALSE(two_sum({}, 0).has_value());
    ZTH_EXPECT_FALSE(two_sum({3}, 6).has_value());
    ZTH_EXPECT_EQ(count_pairs({}, 0), 0LL);
    ZTH_EXPECT_EQ(count_pairs({3}, 6), 0LL);
}
ZTH_TEST("robust", "a number never pairs with itself, but two equal numbers do") {
    ZTH_EXPECT_FALSE(two_sum({3, 1}, 6).has_value());
    ZTH_EXPECT_TRUE(is(two_sum({3, 1, 3}, 6), 0, 2));
}
ZTH_TEST("robust", "with repeated values, the first position is returned") {
    ZTH_EXPECT_TRUE(is(two_sum({5, 5, 1}, 6), 0, 2));
    ZTH_EXPECT_TRUE(is(two_sum({4, 4, 4, 4}, 8), 0, 1));
}
ZTH_TEST("robust", "negative numbers and zero") {
    ZTH_EXPECT_TRUE(is(two_sum({-3, 4, 3, 90}, 0), 0, 2));
    ZTH_EXPECT_TRUE(is(two_sum({0, 4, 0}, 0), 0, 2));
    ZTH_EXPECT_TRUE(is(two_sum({-10, -20, 5}, -30), 0, 1));
}
ZTH_TEST("robust", "sums beyond the int range: INT_MAX + INT_MAX, INT_MIN + INT_MIN") {
    ZTH_EXPECT_TRUE(is(two_sum({INT_MAX, 1, INT_MAX}, 2LL * INT_MAX), 0, 2));
    ZTH_EXPECT_TRUE(is(two_sum({INT_MIN, INT_MIN}, 2LL * INT_MIN), 0, 1));
    ZTH_EXPECT_FALSE(two_sum({INT_MAX, INT_MAX}, -2).has_value());  // added as ints they would wrap around to -2
}
ZTH_TEST("robust", "a complement beyond the int range must not wrap around onto a real number") {
    // 1 + 1 is 2, not 2^32 + 2; as an int, 2^32 + 2 - 1 would wrap to 1, which is in the array
    ZTH_EXPECT_FALSE(two_sum({1, 1}, 4294967298LL).has_value());
    ZTH_EXPECT_EQ(count_pairs({1, 1}, 4294967298LL), 0LL);
}
ZTH_TEST("robust", "count_pairs counts equal values with multiplicity") {
    ZTH_EXPECT_EQ(count_pairs({2, 2, 2}, 4), 3LL);
    ZTH_EXPECT_EQ(count_pairs({3, 3}, 6), 1LL);
    ZTH_EXPECT_EQ(count_pairs({1, 1, 1, 1, 5, 5}, 6), 8LL);
}

// ---- Fast ----------------------------------------------------------------------------------------
ZTH_TEST("fast", "half a million numbers with the only pair at the very end (one pass, not every pair)") {
    const std::size_t n = 500'000;
    V v(n);
    for (std::size_t i = 0; i < n; ++i) v[i] = static_cast<int>(i * 4);  // multiples of 4: no two add up to an odd number
    v[n - 2] = 1;
    v[n - 1] = 2;
    const auto got = two_sum(v, 3);
    ZTH_EXPECT_TRUE(is(got, n - 2, n - 1));
    ZTH_EXPECT_FALSE(two_sum(v, 7).has_value());  // nothing adds up to 7
}
ZTH_TEST("fast", "count_pairs on a million equal numbers: 499,999,500,000 pairs") {
    const V v(1'000'000, 21);
    ZTH_EXPECT_EQ(count_pairs(v, 42), 499'999'500'000LL);
}
ZTH_TEST("fast", "count_pairs on a million different numbers") {
    V v(1'000'000);
    for (std::size_t i = 0; i < v.size(); ++i) v[i] = static_cast<int>(i);
    ZTH_EXPECT_EQ(count_pairs(v, 999'999), 500'000LL);
}
