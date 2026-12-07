#pragma once

#include <cstddef>
#include <vector>

// A read-only view of a vector that COUNTS how many elements are read.
// The tests use the count to check how your algorithm grows with the input, not how fast the machine is.
//
//   Probe p(values);
//   int first = p[0];      // one read
//   p.size();              // free: does not count
//   p.reads();             // how many reads so far
class Probe {
public:
    explicit Probe(const std::vector<int>& values) : values_(&values) {}

    int operator[](std::size_t i) const {
        ++reads_;
        return (*values_)[i];
    }
    std::size_t size() const { return values_->size(); }

    std::size_t reads() const { return reads_; }
    void reset() { reads_ = 0; }

private:
    const std::vector<int>* values_;
    mutable std::size_t reads_ = 0;
};
