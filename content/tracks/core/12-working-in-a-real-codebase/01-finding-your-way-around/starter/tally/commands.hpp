#pragma once

#include <string>
#include <string_view>

#include "tally/budget.hpp"
#include "tally/ledger.hpp"

namespace tally {

// Everything one run of tally knows.
struct Session {
    Ledger ledger;
    Budget budget;
};

// Runs one command line ("add 2026-03-02 groceries 42.50 weekly shop") and returns what to print.
std::string dispatch(Session& session, std::string_view line);

}  // namespace tally
