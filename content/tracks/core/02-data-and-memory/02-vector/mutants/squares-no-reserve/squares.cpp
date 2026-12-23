// MUTANT: correct, but grows by repeated reallocation (fails the Fast tier).
#include "rle.hpp"

std::vector<long long> squares(int n) {
    std::vector<long long> out;
    if (n <= 0) return out;
    
    for (int i = 0; i < n; ++i) {
        out.push_back(static_cast<long long>(i) * i);  // widen BEFORE multiplying: i * i overflows int
    }
    return out;
}
