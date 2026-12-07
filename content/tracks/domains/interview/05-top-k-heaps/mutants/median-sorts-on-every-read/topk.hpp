// MUTANT: median copies and sorts everything added: O(n log n) per call
// Top k with a min-heap, the top k frequent words, and a running median with two heaps.
#pragma once
#include <algorithm>
#include <cstddef>
#include <functional>
#include <queue>
#include <string>
#include <unordered_map>
#include <utility>
#include <vector>

#include "score.hpp"

namespace interview {

// The k largest scores, largest first. A min-heap of the best k so far: its top is the bar to beat. O(n log k).
inline std::vector<Score> k_largest(const std::vector<Score>& values, std::size_t k) {
    if (k == 0) return {};
    std::priority_queue<Score, std::vector<Score>, std::greater<Score>> best;
    for (const Score& s : values) {
        if (best.size() < k) {
            best.push(s);
        } else if (best.top() < s) {
            best.pop();
            best.push(s);
        }
    }
    std::vector<Score> out;
    out.reserve(best.size());
    while (!best.empty()) {
        out.push_back(best.top());  // smallest first
        best.pop();
    }
    std::reverse(out.begin(), out.end());
    return out;
}

// The k most frequent words, most frequent first; equal counts in alphabetical order.
inline std::vector<std::string> top_k_frequent(const std::vector<std::string>& words, std::size_t k) {
    std::unordered_map<std::string, int> counts;
    for (const std::string& w : words) ++counts[w];
    using Entry = std::pair<int, std::string>;
    // "a ranks above b": more occurrences, or the same count and earlier in the alphabet. Used as the heap's
    // "less than", it puts the entry that ranks LOWEST on top: the one a newcomer must beat.
    auto better = [](const Entry& a, const Entry& b) {
        if (a.first != b.first) return a.first > b.first;
        return a.second < b.second;
    };
    if (k == 0) return {};
    std::priority_queue<Entry, std::vector<Entry>, decltype(better)> best(better);
    for (const auto& [word, count] : counts) {
        Entry e{count, word};
        if (best.size() < k) {
            best.push(std::move(e));
        } else if (better(e, best.top())) {  // e beats the lowest one kept
            best.pop();
            best.push(std::move(e));
        }
    }
    std::vector<std::string> out;
    out.reserve(best.size());
    while (!best.empty()) {
        out.push_back(best.top().second);  // lowest first
        best.pop();
    }
    std::reverse(out.begin(), out.end());
    return out;
}

// The median of every number added so far: a max-heap of the lower half and a min-heap of the upper half.
class RunningMedian {
public:
    void add(int x) {
        all_.push_back(x);
        if (lower_.empty() || x <= lower_.top()) lower_.push(x);
        else upper_.push(x);
        // keep the sizes within one of each other, with lower_ never the smaller
        if (lower_.size() > upper_.size() + 1) {
            upper_.push(lower_.top());
            lower_.pop();
        } else if (upper_.size() > lower_.size()) {
            lower_.push(upper_.top());
            upper_.pop();
        }
    }

    double median() const {
        if (lower_.empty()) return 0.0;
        std::vector<int> s = all_;
        std::sort(s.begin(), s.end());
        if (s.size() % 2 == 0) return (static_cast<long long>(s[s.size() / 2 - 1]) + s[s.size() / 2]) / 2.0;
        return s[s.size() / 2];
        if (lower_.size() == upper_.size()) return (static_cast<long long>(lower_.top()) + upper_.top()) / 2.0;
        return lower_.top();
    }

private:
    std::vector<int> all_;
    std::priority_queue<int> lower_;                                       // max-heap: the lower half
    std::priority_queue<int, std::vector<int>, std::greater<int>> upper_;  // min-heap: the upper half
};

}  // namespace interview
