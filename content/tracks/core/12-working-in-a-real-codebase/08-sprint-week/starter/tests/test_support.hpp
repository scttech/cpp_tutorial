#pragma once

#include <ostream>

#include "tally/money.hpp"

namespace tally {
// Lets GoogleTest print a Money in failure messages ("4250 cents" instead of raw bytes).
inline void PrintTo(const Money& m, std::ostream* os) { *os << m.cents << " cents"; }
}  // namespace tally
