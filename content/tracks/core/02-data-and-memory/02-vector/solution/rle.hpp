#pragma once
#include <cstddef>
#include <ostream>
#include <vector>

// One run in a run-length encoding: `count` copies of `value` in a row.
struct Run {
    int value;
    int count;
    bool operator==(const Run&) const = default;
};

inline std::ostream& operator<<(std::ostream& os, const Run& r) {
    return os << r.value << " x" << r.count;
}

// Declarations of the functions you write in this lesson. main.cpp includes this file, and each function
// is defined in its own .cpp file.
std::vector<Run> encode(const std::vector<int>& data);
std::vector<int> decode(const std::vector<Run>& runs);
std::vector<long long> squares(int n);
std::vector<int> make_buffer(std::size_t n);
void remove_evens(std::vector<int>& v);
