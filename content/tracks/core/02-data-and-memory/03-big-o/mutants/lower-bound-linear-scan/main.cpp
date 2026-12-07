// MUTANT: correct, but scans from the front: O(n) reads (fails the Fast tier).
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
    for (std::size_t i = 0; i < sorted.size(); ++i) {
        if (sorted[i] >= x) return i;
    }
    return sorted.size();
}

// Whether two elements at DIFFERENT positions add up to `target`. `sorted` is in ascending order.
// Careful: two ints can add up to more than an int holds. Fast tier: O(n) reads (no loop inside a loop).
bool has_pair_with_sum(const Probe& sorted, long long target) {
    if (sorted.size() < 2) return false;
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
