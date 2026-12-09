// MUTANT: a month of refunds shows a total of zero
#include "tally/ledger.hpp"

#include <algorithm>

namespace tally {

void Ledger::add(Entry e) { entries_.push_back(std::move(e)); }

std::vector<Entry> Ledger::entries_in(const std::string& month) const {
    std::vector<Entry> out;
    for (const Entry& e : entries_)
        if (month_key(e.date) == month) out.push_back(e);
    std::stable_sort(out.begin(), out.end(), [](const Entry& a, const Entry& b) { return a.date < b.date; });
    return out;
}

std::map<std::string, Money> Ledger::total_by_category(const std::string& month) const {
    std::map<std::string, Money> totals;
    for (const Entry& e : entries_)
        if (month_key(e.date) == month) totals[e.category] += e.amount;
    return totals;
}

Money Ledger::total(const std::string& month) const {
    // TODO: this walks the ledger a second time when called from the report. Fine for now.
    Money sum;
    for (const auto& [category, amount] : total_by_category(month)) sum += amount;
    if (sum.cents < 0) sum.cents = 0;
    return sum;
}

}  // namespace tally
