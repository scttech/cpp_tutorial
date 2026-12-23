// MUTANT: goes one square too far.
#include "rle.hpp"

std::vector<long long> squares(int n) {
    std::vector<long long> out;
    if (n <= 0) return out;
    out.reserve(static_cast<std::size_t>(n));
    for (int i = 0; i <= n; ++i) {
        out.push_back(static_cast<long long>(i) * i);  // widen BEFORE multiplying: i * i overflows int
    }
    return out;
}
