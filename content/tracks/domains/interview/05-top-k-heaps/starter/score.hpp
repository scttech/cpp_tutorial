// A score whose comparisons are counted (the Fast tier reads Score::comparisons). Read-only.
#pragma once

namespace interview {

struct Score {
    int value = 0;
    static inline long long comparisons = 0;
};

inline bool operator<(const Score& a, const Score& b) {
    ++Score::comparisons;
    return a.value < b.value;
}
inline bool operator>(const Score& a, const Score& b) {
    ++Score::comparisons;
    return a.value > b.value;
}

}  // namespace interview
