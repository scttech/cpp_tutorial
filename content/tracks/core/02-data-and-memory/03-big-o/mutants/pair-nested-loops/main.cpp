// MUTANT: correct, but tries every pair: O(n^2) reads (fails the Fast tier).
#include <cstddef>
#include <iostream>
#include <numeric>
#include <vector>

#include "probe.hpp"

// How many times n can be halved (n / 2, integer division) before it reaches 1: halvings(16) == 4.
// Anything <= 1 gives 0. (This is log2(n), rounded down.)
int halvings(long long n) {
    int steps = 0;
    while (n > 1) {
        n /= 2;  // halve what is left: the loop runs about log2(n) times
        ++steps;
    }
    return steps;
}

// The index of the first element that is >= x, or sorted.size() if every element is smaller.
// `sorted` is in ascending order and may contain duplicates. Fast tier: O(log n) reads (binary search).
std::size_t lower_bound_index(const Probe& sorted, int x) {
    std::size_t lo = 0;
    std::size_t hi = sorted.size();  // the answer is in [lo, hi]; hi == size() means "none"
    while (lo < hi) {
        std::size_t mid = lo + (hi - lo) / 2;  // not (lo + hi) / 2, which can overflow
        if (sorted[mid] < x) {
            lo = mid + 1;  // mid and everything before it are too small
        } else {
            hi = mid;  // mid is a candidate; the first one may be further left
        }
    }
    return lo;
}

// Whether two elements at DIFFERENT positions add up to `target`. `sorted` is in ascending order.
// Careful: two ints can add up to more than an int holds. Fast tier: O(n) reads (no loop inside a loop).
bool has_pair_with_sum(const Probe& sorted, long long target) {
    for (std::size_t a = 0; a < sorted.size(); ++a)
        for (std::size_t b = a + 1; b < sorted.size(); ++b)
            if (static_cast<long long>(sorted[a]) + sorted[b] == target) return true;
    return false;
    std::size_t i = 0;
    std::size_t j = sorted.size() - 1;
    long long left = sorted[i];
    long long right = sorted[j];
    while (i < j) {
        long long sum = left + right;  // in long long: two big ints would overflow an int
        if (sum == target) return true;
        if (sum < target) {
            ++i;  // need a bigger sum: move the left end up
            if (i < j) left = sorted[i];
        } else {
            --j;  // need a smaller sum: move the right end down
            if (i < j) right = sorted[j];
        }
    }
    return false;
}

// How many different values `sorted` holds. Equal values are next to each other. Fast tier: O(n) reads.
std::size_t count_distinct(const Probe& sorted) {
    if (sorted.size() == 0) return 0;
    std::size_t count = 1;
    int previous = sorted[0];
    for (std::size_t i = 1; i < sorted.size(); ++i) {
        int current = sorted[i];
        if (current != previous) ++count;  // a new value starts here
        previous = current;
    }
    return count;
}

int main() {
    std::cout << "halvings(1'000'000) = " << halvings(1'000'000) << "\n";

    std::vector<int> data(1'000'000);
    std::iota(data.begin(), data.end(), 0);  // 0, 1, 2, ..., 999'999
    Probe p(data);
    std::size_t i = lower_bound_index(p, 765'432);
    std::cout << "lower_bound_index(765432) = " << i << " after " << p.reads() << " reads\n";
}
