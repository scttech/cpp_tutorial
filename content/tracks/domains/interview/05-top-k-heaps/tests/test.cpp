#include <algorithm>
#include <climits>
#include <cstddef>
#include <random>
#include <string>
#include <vector>

#include "topk.hpp"
#include "zth_test.hpp"

using interview::Score;
using Strings = std::vector<std::string>;

static std::vector<Score> scores(std::initializer_list<int> v) {
    std::vector<Score> out;
    for (int x : v) out.push_back({x});
    return out;
}
static std::vector<int> ints(const std::vector<Score>& v) {
    std::vector<int> out;
    for (const Score& s : v) out.push_back(s.value);
    return out;
}

// ---- Works ---------------------------------------------------------------------------------------
ZTH_TEST("works", "k_largest: the 3 largest of 8, largest first") {
    ZTH_EXPECT_TRUE(ints(interview::k_largest(scores({42, 7, 99, 13, 58, 71, 3, 88}), 3)) == (std::vector<int>{99, 88, 71}));
}
ZTH_TEST("works", "top_k_frequent: the 2 most frequent words") {
    ZTH_EXPECT_TRUE(interview::top_k_frequent({"the", "cat", "the", "dog", "cat", "the"}, 2) == (Strings{"the", "cat"}));
}
ZTH_TEST("works", "RunningMedian: odd and even counts") {
    interview::RunningMedian m;
    m.add(5);
    ZTH_EXPECT_NEAR(m.median(), 5.0, 1e-9);
    m.add(15);
    ZTH_EXPECT_NEAR(m.median(), 10.0, 1e-9);
    m.add(1);
    ZTH_EXPECT_NEAR(m.median(), 5.0, 1e-9);
    m.add(3);
    ZTH_EXPECT_NEAR(m.median(), 4.0, 1e-9);
}

// ---- Robust --------------------------------------------------------------------------------------
ZTH_TEST("robust", "k_largest with k = 0, k larger than the input, and an empty input") {
    ZTH_EXPECT_TRUE(interview::k_largest(scores({1, 2, 3}), 0).empty());
    ZTH_EXPECT_TRUE(ints(interview::k_largest(scores({2, 9, 4}), 10)) == (std::vector<int>{9, 4, 2}));
    ZTH_EXPECT_TRUE(interview::k_largest({}, 5).empty());
}
ZTH_TEST("robust", "k_largest keeps duplicates and handles negative numbers") {
    ZTH_EXPECT_TRUE(ints(interview::k_largest(scores({5, 5, 5, 1}), 2)) == (std::vector<int>{5, 5}));
    ZTH_EXPECT_TRUE(ints(interview::k_largest(scores({-5, -1, -9, INT_MIN}), 2)) == (std::vector<int>{-1, -5}));
}
ZTH_TEST("robust", "k_largest agrees with sorting on 200 random inputs") {
    std::mt19937 rng(3);
    for (int round = 0; round < 200; ++round) {
        std::vector<Score> v(rng() % 30);
        for (Score& s : v) s.value = static_cast<int>(rng() % 50) - 25;
        const std::size_t k = rng() % 12;
        std::vector<int> want = ints(v);
        std::sort(want.rbegin(), want.rend());
        want.resize(std::min(k, want.size()));
        ZTH_EXPECT_TRUE(ints(interview::k_largest(v, k)) == want);
    }
}
ZTH_TEST("robust", "top_k_frequent breaks ties alphabetically, even for the last place") {
    // b, a and c all appear twice: the alphabetically first two win
    ZTH_EXPECT_TRUE(interview::top_k_frequent({"c", "b", "a", "c", "b", "a", "z"}, 2) == (Strings{"a", "b"}));
    ZTH_EXPECT_TRUE(interview::top_k_frequent({"pear", "apple", "pear", "fig", "apple", "fig", "fig"}, 3) == (Strings{"fig", "apple", "pear"}));
}
ZTH_TEST("robust", "top_k_frequent with k = 0, k beyond the number of distinct words, no words") {
    ZTH_EXPECT_TRUE(interview::top_k_frequent({"a", "b"}, 0).empty());
    ZTH_EXPECT_TRUE(interview::top_k_frequent({"b", "a", "b"}, 5) == (Strings{"b", "a"}));
    ZTH_EXPECT_TRUE(interview::top_k_frequent({}, 3).empty());
}
ZTH_TEST("robust", "RunningMedian of nothing is 0; of equal values, that value") {
    interview::RunningMedian m;
    ZTH_EXPECT_NEAR(m.median(), 0.0, 1e-9);
    for (int i = 0; i < 5; ++i) m.add(7);
    ZTH_EXPECT_NEAR(m.median(), 7.0, 1e-9);
}
ZTH_TEST("robust", "RunningMedian: an even count averages without int overflow or rounding") {
    interview::RunningMedian m;
    m.add(INT_MAX);
    m.add(INT_MAX - 1);
    ZTH_EXPECT_NEAR(m.median(), INT_MAX - 0.5, 1e-6);
    interview::RunningMedian n;
    n.add(2);
    n.add(3);
    ZTH_EXPECT_NEAR(n.median(), 2.5, 1e-9);
    interview::RunningMedian low;
    low.add(INT_MIN);
    low.add(INT_MIN);
    ZTH_EXPECT_NEAR(low.median(), static_cast<double>(INT_MIN), 1e-6);
}
ZTH_TEST("robust", "RunningMedian agrees with sorting after every add, in any order") {
    std::mt19937 rng(11);
    for (int round = 0; round < 30; ++round) {
        interview::RunningMedian m;
        std::vector<int> seen;
        for (int i = 0; i < 60; ++i) {
            const int x = static_cast<int>(rng() % 41) - 20;
            m.add(x);
            seen.push_back(x);
            std::vector<int> s = seen;
            std::sort(s.begin(), s.end());
            const std::size_t n = s.size();
            const double want = n % 2 ? s[n / 2] : (s[n / 2 - 1] + s[n / 2]) / 2.0;
            ZTH_EXPECT_NEAR(m.median(), want, 1e-9);
        }
    }
}

// ---- Fast ----------------------------------------------------------------------------------------
ZTH_TEST("fast", "the 10 largest of a million scores with at most 5 comparisons per score") {
    std::mt19937 rng(5);
    std::vector<Score> v(1'000'000);
    for (Score& s : v) s.value = static_cast<int>(rng() % 1'000'000'000);
    v[123'456].value = 2'000'000'000;
    Score::comparisons = 0;
    const auto top = interview::k_largest(v, 10);
    const long long used = Score::comparisons;
    ZTH_EXPECT_EQ(top.size(), std::size_t{10});
    ZTH_EXPECT_EQ(top[0].value, 2'000'000'000);
    ZTH_EXPECT_TRUE(used <= 5'000'000);
}
ZTH_TEST("fast", "top 5 of a million words drawn from 100,000 different ones") {
    std::vector<std::string> words;
    words.reserve(1'000'000);
    for (int i = 0; i < 1'000'000; ++i) words.push_back("w" + std::to_string(i % 100'000));
    for (int i = 0; i < 50; ++i) words.push_back("hot");
    const auto top = interview::top_k_frequent(words, 5);
    ZTH_EXPECT_TRUE(top.size() == 5 && top[0] == "hot");
}
ZTH_TEST("fast", "a million adds, with the median read after each one") {
    interview::RunningMedian m;
    double last = 0;
    for (int i = 1; i <= 1'000'000; ++i) {
        m.add(static_cast<int>(static_cast<long long>(i) * 7919 % 1'000'003));
        last = m.median();
    }
    ZTH_EXPECT_TRUE(last > 400'000 && last < 600'000);
}
