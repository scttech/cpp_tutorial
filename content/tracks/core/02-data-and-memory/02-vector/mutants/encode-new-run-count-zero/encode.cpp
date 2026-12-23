// MUTANT: a new run starts with count 0, so every run is one short.
#include "rle.hpp"

std::vector<Run> encode(const std::vector<int>& data) {
    std::vector<Run> runs;
    for (int x : data) {
        if (!runs.empty() && runs.back().value == x) {
            ++runs.back().count;  // extend the current run
        } else {
            runs.push_back({x, 0});
        }
    }
    return runs;
}
