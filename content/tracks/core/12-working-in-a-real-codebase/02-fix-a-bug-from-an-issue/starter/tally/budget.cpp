#include "tally/budget.hpp"

namespace tally {

void Budget::set_limit(const std::string& category, Money limit) { limits_[category] = limit; }

std::optional<Money> Budget::limit_for(const std::string& category) const {
    auto it = limits_.find(category);
    if (it == limits_.end()) return std::nullopt;
    return it->second;
}

std::vector<Warning> Budget::check(const Ledger& ledger, const std::string& month) const {
    std::vector<Warning> warnings;
    const auto totals = ledger.total_by_category(month);
    for (const auto& [category, limit] : limits_) {
        auto it = totals.find(category);
        if (it == totals.end()) continue;
        if (it->second > limit) warnings.push_back(Warning{category, it->second, limit});
    }
    return warnings;
}

}  // namespace tally
