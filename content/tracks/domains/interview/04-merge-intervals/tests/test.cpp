#include <algorithm>
#include <climits>
#include <cstddef>
#include <random>
#include <vector>

#include "intervals.hpp"
#include "zth_test.hpp"

using interview::Interval;
using V = std::vector<Interval>;

// ---- Works ---------------------------------------------------------------------------------------
ZTH_TEST("works", "merge [1,3] [2,6] [8,10] [15,18] -> [1,6] [8,10] [15,18]") {
    ZTH_EXPECT_TRUE(interview::merge({{1, 3}, {2, 6}, {8, 10}, {15, 18}}) == (V{{1, 6}, {8, 10}, {15, 18}}));
}
ZTH_TEST("works", "merge sorts its result: unsorted input") {
    ZTH_EXPECT_TRUE(interview::merge({{8, 10}, {1, 3}, {15, 18}, {2, 6}}) == (V{{1, 6}, {8, 10}, {15, 18}}));
}
ZTH_TEST("works", "an interval nested inside another disappears into it") {
    ZTH_EXPECT_TRUE(interview::merge({{1, 10}, {2, 3}, {4, 5}}) == (V{{1, 10}}));
}
ZTH_TEST("works", "insert merges the new interval into a merged list") {
    ZTH_EXPECT_TRUE(interview::insert({{1, 2}, {3, 5}, {6, 7}, {8, 10}, {12, 16}}, {4, 8}) == (V{{1, 2}, {3, 10}, {12, 16}}));
    ZTH_EXPECT_TRUE(interview::insert({{1, 3}, {6, 9}}, {4, 4}) == (V{{1, 3}, {4, 4}, {6, 9}}));
    ZTH_EXPECT_TRUE(interview::insert({{1, 3}, {6, 9}}, {3, 6}) == (V{{1, 9}}));
}
ZTH_TEST("works", "covered_length counts the points of the union") {
    ZTH_EXPECT_EQ(interview::covered_length({{1, 3}, {2, 6}, {8, 10}}), 9LL);
}

// ---- Robust --------------------------------------------------------------------------------------
ZTH_TEST("robust", "empty input gives empty output") {
    ZTH_EXPECT_TRUE(interview::merge({}).empty());
    ZTH_EXPECT_TRUE(interview::insert({}, {2, 5}) == (V{{2, 5}}));
    ZTH_EXPECT_EQ(interview::covered_length({}), 0LL);
}
ZTH_TEST("robust", "touching intervals merge; intervals one apart do not") {
    ZTH_EXPECT_TRUE(interview::merge({{1, 3}, {3, 5}}) == (V{{1, 5}}));
    ZTH_EXPECT_TRUE(interview::merge({{1, 3}, {4, 5}}) == (V{{1, 3}, {4, 5}}));
}
ZTH_TEST("robust", "single points and duplicates") {
    ZTH_EXPECT_TRUE(interview::merge({{4, 4}, {4, 4}, {1, 1}}) == (V{{1, 1}, {4, 4}}));
    ZTH_EXPECT_EQ(interview::covered_length({{4, 4}, {4, 4}, {1, 1}}), 2LL);
}
ZTH_TEST("robust", "a later interval that starts inside but ends earlier does not shrink the result") {
    ZTH_EXPECT_TRUE(interview::merge({{2, 3}, {1, 10}, {5, 6}, {9, 12}}) == (V{{1, 12}}));
}
ZTH_TEST("robust", "sorting by end would be wrong: [5,6] and [1,10]") {
    ZTH_EXPECT_TRUE(interview::merge({{5, 6}, {1, 10}}) == (V{{1, 10}}));
}
ZTH_TEST("robust", "INT_MIN and INT_MAX ends; the length needs a long long") {
    ZTH_EXPECT_TRUE(interview::merge({{0, INT_MAX}, {INT_MIN, 0}}) == (V{{INT_MIN, INT_MAX}}));
    ZTH_EXPECT_EQ(interview::covered_length({{INT_MIN, INT_MAX}}), 4294967296LL);
}
ZTH_TEST("robust", "insert at the front, at the back, and across everything") {
    const V list = {{5, 7}, {10, 12}};
    ZTH_EXPECT_TRUE(interview::insert(list, {1, 2}) == (V{{1, 2}, {5, 7}, {10, 12}}));
    ZTH_EXPECT_TRUE(interview::insert(list, {20, 30}) == (V{{5, 7}, {10, 12}, {20, 30}}));
    ZTH_EXPECT_TRUE(interview::insert(list, {0, 100}) == (V{{0, 100}}));
    ZTH_EXPECT_TRUE(interview::insert(list, {7, 10}) == (V{{5, 12}}));
    ZTH_EXPECT_TRUE(interview::insert(list, {8, 9}) == (V{{5, 7}, {8, 9}, {10, 12}}));
    ZTH_EXPECT_TRUE(interview::insert(list, {6, 6}) == list);
}
ZTH_TEST("robust", "merge agrees with a slow point-by-point model on 300 random lists") {
    std::mt19937 rng(7);
    for (int round = 0; round < 300; ++round) {
        V v(rng() % 8);
        for (Interval& x : v) {
            x.start = static_cast<int>(rng() % 30);
            x.end = x.start + static_cast<int>(rng() % 6);
        }
        // doubled coordinates: [a, b] covers 2a..2b, so [1,3] and [4,5] leave the gap 7 between them
        bool on[80] = {};
        for (const Interval& x : v)
            for (int p = 2 * x.start; p <= 2 * x.end; ++p) on[p] = true;
        V want;
        for (int p = 0; p < 80; ++p) {
            if (!on[p]) continue;
            if (p > 0 && on[p - 1]) want.back().end = p / 2;
            else want.push_back({p / 2, p / 2});
        }
        ZTH_EXPECT_TRUE(interview::merge(v) == want);
        const V merged = interview::merge(v);
        const Interval extra{static_cast<int>(rng() % 30), 0};
        V more = v;
        more.push_back({extra.start, extra.start + static_cast<int>(rng() % 6)});
        ZTH_EXPECT_TRUE(interview::insert(merged, more.back()) == interview::merge(more));
    }
}

// ---- Fast ----------------------------------------------------------------------------------------
ZTH_TEST("fast", "a million intervals in random order (sort once, sweep once)") {
    std::mt19937 rng(42);
    V v(1'000'000);
    for (std::size_t i = 0; i < v.size(); ++i) v[i] = {static_cast<int>(i * 10), static_cast<int>(i * 10 + 4)};
    std::shuffle(v.begin(), v.end(), rng);
    const V merged = interview::merge(v);
    ZTH_EXPECT_EQ(merged.size(), v.size());
    ZTH_EXPECT_TRUE(merged.front() == (Interval{0, 4}));
    v.push_back({0, 10'000'000});
    ZTH_EXPECT_EQ(interview::merge(v).size(), std::size_t{1});
}
ZTH_TEST("fast", "300 inserts into a merged list of 50,000") {
    V list(50'000);
    for (std::size_t i = 0; i < list.size(); ++i) list[i] = {static_cast<int>(i * 10), static_cast<int>(i * 10 + 4)};
    for (int k = 0; k < 300; ++k) list = interview::insert(list, {k * 1000 + 6, k * 1000 + 7});
    ZTH_EXPECT_EQ(list.size(), std::size_t{50'300});
}
