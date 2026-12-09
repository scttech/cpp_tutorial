#pragma once

#include <map>
#include <optional>
#include <string>
#include <vector>

#include "tally/ledger.hpp"
#include "tally/money.hpp"

namespace tally {

struct Warning {
    std::string category;
    Money spent;
    Money limit;
};

// A monthly spending limit per category. The same limits apply to every month.
class Budget {
public:
    void set_limit(const std::string& category, Money limit);
    std::optional<Money> limit_for(const std::string& category) const;

    // The categories that went over their limit in a month, in category order.
    std::vector<Warning> check(const Ledger& ledger, const std::string& month) const;

private:
    std::map<std::string, Money> limits_;
};

}  // namespace tally
