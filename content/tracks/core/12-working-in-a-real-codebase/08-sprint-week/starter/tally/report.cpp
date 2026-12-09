#include "tally/report.hpp"

namespace tally {

namespace {

std::string pad_right(std::string s, std::size_t width) {
    if (s.size() < width) s.append(width - s.size(), ' ');
    return s;
}

std::string pad_left(std::string s, std::size_t width) {
    if (s.size() < width) s.insert(0, width - s.size(), ' ');
    return s;
}

}  // namespace

std::string monthly_report(const Ledger& ledger, const Budget& budget, const std::string& month) {
    std::string out = "Report for " + month + "\n";
    const auto totals = ledger.total_by_category(month);
    if (totals.empty()) return out + "  no expenses\n";

    for (const auto& [category, amount] : totals) {
        std::string line = "  " + pad_right(category, 14) + pad_left(format_money(amount), 10);
        if (auto limit = budget.limit_for(category)) line += "  of " + format_money(*limit);
        out += line + "\n";
    }
    out += "  " + pad_right("total", 14) + pad_left(format_money(ledger.total(month)), 10) + "\n";

    for (const Warning& w : budget.check(ledger, month))
        out += "  ! " + w.category + " is over budget by " + format_money(w.spent - w.limit) + "\n";
    return out;
}

}  // namespace tally
