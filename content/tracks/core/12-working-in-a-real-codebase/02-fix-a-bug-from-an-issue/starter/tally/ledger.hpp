#pragma once

#include <map>
#include <string>
#include <vector>

#include "tally/date.hpp"
#include "tally/money.hpp"

namespace tally {

struct Entry {
    Date date;
    std::string category;
    Money amount;
    std::string note;
};

// Every recorded expense, in the order they were added.
class Ledger {
public:
    void add(Entry e);

    const std::vector<Entry>& entries() const { return entries_; }

    // The entries filed under a month ("2026-03"), oldest first.
    std::vector<Entry> entries_in(const std::string& month) const;

    // Sum per category for one month. Categories with no entries that month are absent.
    std::map<std::string, Money> total_by_category(const std::string& month) const;

    // Sum of every entry in the month.
    Money total(const std::string& month) const;

private:
    std::vector<Entry> entries_;
};

}  // namespace tally
