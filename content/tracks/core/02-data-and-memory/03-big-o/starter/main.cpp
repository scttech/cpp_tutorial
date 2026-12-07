#include <cstddef>
#include <iostream>
#include <numeric>
#include <vector>

#include "probe.hpp"

// How many times n can be halved (n / 2, integer division) before it reaches 1: halvings(16) == 4.
// Anything <= 1 gives 0. (This is log2(n), rounded down.)
int halvings(long long n) {
    // TODO
    (void)n;
    return 0;
}

// The index of the first element that is >= x, or sorted.size() if every element is smaller.
// `sorted` is in ascending order and may contain duplicates. Fast tier: O(log n) reads (binary search).
std::size_t lower_bound_index(const Probe& sorted, int x) {
    // TODO
    (void)sorted;
    (void)x;
    return 0;
}

// Whether two elements at DIFFERENT positions add up to `target`. `sorted` is in ascending order.
// Careful: two ints can add up to more than an int holds. Fast tier: O(n) reads (no loop inside a loop).
bool has_pair_with_sum(const Probe& sorted, long long target) {
    // TODO
    (void)sorted;
    (void)target;
    return false;
}

// How many different values `sorted` holds. Equal values are next to each other. Fast tier: O(n) reads.
std::size_t count_distinct(const Probe& sorted) {
    // TODO
    (void)sorted;
    return 0;
}

int main() {
    std::cout << "halvings(1'000'000) = " << halvings(1'000'000) << "\n";

    std::vector<int> data(1'000'000);
    std::iota(data.begin(), data.end(), 0);  // 0, 1, 2, ..., 999'999
    Probe p(data);
    std::size_t i = lower_bound_index(p, 765'432);
    std::cout << "lower_bound_index(765432) = " << i << " after " << p.reads() << " reads\n";
}
