// Heaps on a few examples. Read-only. Press Run.
#include <iostream>
#include <string>
#include <vector>

#include "topk.hpp"

using interview::Score;

int main() {
    std::vector<Score> scores;
    for (int v : {42, 7, 99, 13, 58, 71, 3, 88}) scores.push_back({v});
    std::cout << "3 largest:";
    for (const Score& s : interview::k_largest(scores, 3)) std::cout << " " << s.value;
    std::cout << "\n";

    const std::vector<std::string> words = {"the", "cat", "the", "dog", "a", "cat", "the", "a"};
    std::cout << "2 most frequent:";
    for (const std::string& w : interview::top_k_frequent(words, 2)) std::cout << " " << w;
    std::cout << "\n";

    interview::RunningMedian m;
    for (int x : {5, 15, 1, 3}) {
        m.add(x);
        std::cout << "after " << x << ": median " << m.median() << "\n";
    }
}
