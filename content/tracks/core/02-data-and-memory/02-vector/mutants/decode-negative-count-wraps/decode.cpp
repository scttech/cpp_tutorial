// MUTANT: converts a negative count to size_t, which wraps to a huge reserve.
#include "rle.hpp"

std::vector<int> decode(const std::vector<Run>& runs) {
    std::size_t total = 0;
    for (const Run& r : runs) {
        total += static_cast<std::size_t>(r.count);
    }
    std::vector<int> out;
    out.reserve(total);  // one allocation instead of repeated growth
    for (const Run& r : runs) {
        for (int i = 0; i < r.count; ++i) out.push_back(r.value);
    }
    return out;
}
