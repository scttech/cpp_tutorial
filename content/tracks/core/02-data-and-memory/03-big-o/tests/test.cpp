#include <climits>
#include <cstddef>
#include <numeric>
#include <vector>

#include "probe.hpp"
#include "zth_test.hpp"

int halvings(long long);
std::size_t lower_bound_index(const Probe&, int);
bool has_pair_with_sum(const Probe&, long long);
std::size_t count_distinct(const Probe&);

using V = std::vector<int>;

static std::size_t lb(const V& v, int x) {
    Probe p(v);
    return lower_bound_index(p, x);
}
static bool pair(const V& v, long long target) {
    Probe p(v);
    return has_pair_with_sum(p, target);
}
static std::size_t distinct(const V& v) {
    Probe p(v);
    return count_distinct(p);
}
static V iota_vector(std::size_t n, int start = 0) {
    V v(n);
    std::iota(v.begin(), v.end(), start);
    return v;
}

// ---- Works ---------------------------------------------------------------------------------------
ZTH_TEST("works", "halvings counts how many times n halves down to 1") {
    ZTH_EXPECT_EQ(halvings(16), 4);
    ZTH_EXPECT_EQ(halvings(2), 1);
    ZTH_EXPECT_EQ(halvings(1'000'000), 19);
}
ZTH_TEST("works", "halvings rounds down for numbers that are not powers of two") {
    ZTH_EXPECT_EQ(halvings(17), 4);
    ZTH_EXPECT_EQ(halvings(31), 4);
    ZTH_EXPECT_EQ(halvings(3), 1);
}
ZTH_TEST("works", "lower_bound_index finds an element that is present") {
    ZTH_EXPECT_EQ(lb({1, 3, 5, 7, 9}, 7), std::size_t{3});
    ZTH_EXPECT_EQ(lb({1, 3, 5, 7, 9}, 1), std::size_t{0});
}
ZTH_TEST("works", "lower_bound_index gives where a missing value would go") {
    ZTH_EXPECT_EQ(lb({1, 3, 5, 7, 9}, 4), std::size_t{2});
    ZTH_EXPECT_EQ(lb({1, 3, 5, 7, 9}, 0), std::size_t{0});
}
ZTH_TEST("works", "has_pair_with_sum finds a pair and rejects an impossible sum") {
    ZTH_EXPECT_TRUE(pair({1, 2, 4, 7, 11}, 9));
    ZTH_EXPECT_TRUE(pair({1, 2, 4, 7, 11}, 18));
    ZTH_EXPECT_FALSE(pair({1, 2, 4, 7, 11}, 10));
}
ZTH_TEST("works", "count_distinct counts each value once") {
    ZTH_EXPECT_EQ(distinct({1, 1, 2, 3, 3, 3, 8}), std::size_t{4});
    ZTH_EXPECT_EQ(distinct({5, 6, 7}), std::size_t{3});
}

// ---- Robust --------------------------------------------------------------------------------------
ZTH_TEST("robust", "halvings of 1, 0 and negative numbers is 0") {
    ZTH_EXPECT_EQ(halvings(1), 0);
    ZTH_EXPECT_EQ(halvings(0), 0);
    ZTH_EXPECT_EQ(halvings(-8), 0);
}
ZTH_TEST("robust", "lower_bound_index returns size() when every element is smaller") {
    ZTH_EXPECT_EQ(lb({1, 3, 5}, 6), std::size_t{3});
    ZTH_EXPECT_EQ(lb({1, 3, 5}, INT_MAX), std::size_t{3});
}
ZTH_TEST("robust", "lower_bound_index of an empty range is 0") {
    ZTH_EXPECT_EQ(lb({}, 42), std::size_t{0});
}
ZTH_TEST("robust", "lower_bound_index finds the FIRST of equal elements") {
    ZTH_EXPECT_EQ(lb({1, 4, 4, 4, 4, 9}, 4), std::size_t{1});
    ZTH_EXPECT_EQ(lb({4, 4, 4, 4}, 4), std::size_t{0});
}
ZTH_TEST("robust", "lower_bound_index handles negative values and INT_MIN") {
    ZTH_EXPECT_EQ(lb({INT_MIN, -5, -1, 0, 3}, -2), std::size_t{2});
    ZTH_EXPECT_EQ(lb({INT_MIN, -5, -1, 0, 3}, INT_MIN), std::size_t{0});
}
ZTH_TEST("robust", "has_pair_with_sum needs two different positions") {
    ZTH_EXPECT_FALSE(pair({5}, 10));
    ZTH_EXPECT_FALSE(pair({1, 5, 9}, 18));     // 9 + 9 would need the same 9 twice
    ZTH_EXPECT_TRUE(pair({1, 5, 5, 9}, 10));   // two different 5s
}
ZTH_TEST("robust", "has_pair_with_sum of an empty range is false") {
    ZTH_EXPECT_FALSE(pair({}, 0));
}
ZTH_TEST("robust", "has_pair_with_sum adds big values without int overflow") {
    ZTH_EXPECT_TRUE(pair({1, INT_MAX - 1, INT_MAX}, 2LL * INT_MAX - 1));
    ZTH_EXPECT_FALSE(pair({1, INT_MAX - 1, INT_MAX}, -3));  // (INT_MAX - 1) + INT_MAX added as ints wraps around to -3
    ZTH_EXPECT_TRUE(pair({INT_MIN, INT_MIN + 1, 0}, 2LL * INT_MIN + 1));
}
ZTH_TEST("robust", "count_distinct of an empty range is 0, of one element 1") {
    ZTH_EXPECT_EQ(distinct({}), std::size_t{0});
    ZTH_EXPECT_EQ(distinct({7}), std::size_t{1});
    ZTH_EXPECT_EQ(distinct({7, 7, 7, 7}), std::size_t{1});
}

// ---- Fast: count the reads on big inputs ---------------------------------------------------------
ZTH_TEST("fast", "halvings of the largest long long is quick (a halving loop, not a counting loop)") {
    ZTH_EXPECT_EQ(halvings(LLONG_MAX), 62);
}
ZTH_TEST("fast", "lower_bound_index reads about log2(n) elements: at most 22 of 1,048,576") {
    V v = iota_vector(1 << 20);
    for (int x : {0, 765'432, (1 << 20) - 1, 1 << 20, -1}) {
        Probe p(v);
        std::size_t i = lower_bound_index(p, x);
        ZTH_EXPECT_EQ(i, static_cast<std::size_t>(x < 0 ? 0 : x));
        ZTH_EXPECT_TRUE(p.reads() <= 22);
    }
}
ZTH_TEST("fast", "has_pair_with_sum reads at most 2n elements of 200,000") {
    V v = iota_vector(200'000);
    Probe p(v);
    ZTH_EXPECT_FALSE(has_pair_with_sum(p, 1'000'000));  // larger than any two elements can add up to
    ZTH_EXPECT_TRUE(p.reads() <= 400'000);
    Probe q(v);
    ZTH_EXPECT_TRUE(has_pair_with_sum(q, 100'001));
    ZTH_EXPECT_TRUE(q.reads() <= 400'000);
}
ZTH_TEST("fast", "count_distinct reads at most 2n elements of 200,000") {
    V v(200'000);
    for (std::size_t i = 0; i < v.size(); ++i) v[i] = static_cast<int>(i / 3);  // 0 0 0 1 1 1 2 ...
    Probe p(v);
    ZTH_EXPECT_EQ(count_distinct(p), std::size_t{66'667});
    ZTH_EXPECT_TRUE(p.reads() <= 400'000);
}
