// MUTANT: emits count + 1 copies of each value.
#include "rle.hpp"

std::vector<int> decode(const std::vector<Run>& runs) {
    std::size_t total = 0;
    for (const Run& r : runs) {
        if (r.count > 0) total += static_cast<std::size_t>(r.count);
    }
    std::vector<int> out;
    out.reserve(total);  // one allocation instead of repeated growth
    for (const Run& r : runs) {
        for (int i = 0; i <= r.count; ++i) out.push_back(r.value);
    }
    return out;
}
