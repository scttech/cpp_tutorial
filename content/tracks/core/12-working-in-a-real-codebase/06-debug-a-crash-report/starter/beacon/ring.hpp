#pragma once

#include <cstddef>
#include <vector>

#include "beacon/types.hpp"

namespace beacon {

// The most recent readings, oldest first. When it is full, a new reading replaces the oldest one.
class ReadingRing {
public:
    explicit ReadingRing(std::size_t capacity) : slots_(capacity == 0 ? 1 : capacity) {}

    void push(const Reading& r) {
        slots_[(first_ + count_) % slots_.size()] = r;
        if (count_ < slots_.size())
            ++count_;
        else
            first_ = (first_ + 1) % slots_.size();
    }

    std::size_t size() const { return count_; }

    // Removes and returns everything, oldest first.
    std::vector<Reading> drain() {
        std::vector<Reading> out;
        out.reserve(count_);
        for (std::size_t i = 0; i < count_; ++i) out.push_back(slots_[(first_ + i) % slots_.size()]);
        first_ = 0;
        count_ = 0;
        return out;
    }

private:
    std::vector<Reading> slots_;
    std::size_t first_ = 0;
    std::size_t count_ = 0;
};

}  // namespace beacon
