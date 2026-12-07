// Sliding windows on a few examples. Read-only. Press Run.
#include <iostream>
#include <string_view>
#include <vector>

#include "window.hpp"

int main() {
    for (std::string_view s : {"abcabcbb", "bbbbb", "pwwkew", "abba"})
        std::cout << "longest without repeats in \"" << s << "\": " << interview::longest_unique(s) << "\n";

    const std::vector<int> temps = {3, -1, 4, 1, 5, -9, 2, 6};
    const auto best = interview::max_window_sum(temps, 3);
    std::cout << "best 3-day total: " << (best ? *best : 0) << "\n";

    std::cout << "shortest run adding up to at least 7 in {2, 3, 1, 2, 4, 3}: " << interview::shortest_at_least({2, 3, 1, 2, 4, 3}, 7) << "\n";
}
