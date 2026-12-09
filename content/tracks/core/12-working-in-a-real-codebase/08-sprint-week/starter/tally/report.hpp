#pragma once

#include <string>

#include "tally/budget.hpp"
#include "tally/ledger.hpp"

namespace tally {

// The text of the `report` command for one month: a line per category, the total, then budget warnings.
std::string monthly_report(const Ledger& ledger, const Budget& budget, const std::string& month);

}  // namespace tally
