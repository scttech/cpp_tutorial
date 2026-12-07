// Two Sum on a few examples. Read-only. Press Run.
#include <iostream>
#include <vector>

#include "two_sum.hpp"

int main() {
    const std::vector<int> prices = {7, 2, 11, 15, 4, 5};
    for (long long target : {9, 26, 3}) {
        const auto pair = interview::two_sum(prices, target);
        if (pair) std::cout << "target " << target << ": positions " << pair->first << " and " << pair->second << "\n";
        else std::cout << "target " << target << ": no pair\n";
    }
    std::cout << "pairs adding up to 4 in {2, 2, 2}: " << interview::count_pairs({2, 2, 2}, 4) << "\n";
}
