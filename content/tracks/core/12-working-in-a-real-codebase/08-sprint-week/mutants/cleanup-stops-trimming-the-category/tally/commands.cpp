#include "tally/commands.hpp"

#include <vector>

#include "tally/csv.hpp"
#include "tally/report.hpp"
#include "tally/strings.hpp"

namespace tally {

namespace {

const char* const kHelp =
    "commands:\n"
    "  add DATE CATEGORY AMOUNT [NOTE...]   record an expense (DATE is YYYY-MM-DD)\n"
    "  budget CATEGORY AMOUNT               set a monthly limit\n"
    "  report MONTH                         totals for a month (MONTH is YYYY-MM)\n"
    "  export MONTH                         the month's expenses as CSV (what import reads)\n"
    "  import CSV-LINE                      add one row of a bank export\n"
    "  help                                 this text\n";

std::string cmd_add(Session& s, const std::vector<std::string>& w) {
    if (w.size() < 4) return "usage: add DATE CATEGORY AMOUNT [NOTE...]\n";
    const auto date = parse_date(w[1]);
    if (!date) return "error: '" + w[1] + "' is not a date (YYYY-MM-DD)\n";
    const auto amount = parse_money(w[3]);
    if (!amount) return "error: '" + w[3] + "' is not an amount\n";
    s.ledger.add(Entry{*date, w[2], *amount, join_from(w, 4)});
    return "added " + format_money(*amount) + " to " + w[2] + " on " + format_date(*date) + "\n";
}

std::string cmd_budget(Session& s, const std::vector<std::string>& w) {
    if (w.size() != 3) return "usage: budget CATEGORY AMOUNT\n";
    const auto amount = parse_money(w[2]);
    if (!amount || amount->cents < 0) return "error: '" + w[2] + "' is not a limit\n";
    s.budget.set_limit(w[1], *amount);
    return "budget for " + w[1] + " is " + format_money(*amount) + " a month\n";
}

std::string cmd_report(Session& s, const std::vector<std::string>& w) {
    if (w.size() != 2 || !is_month_key(w[1])) return "usage: report MONTH (YYYY-MM)\n";
    return monthly_report(s.ledger, s.budget, w[1]);
}

std::string cmd_export(Session& s, const std::vector<std::string>& w) {
    if (w.size() != 2 || !is_month_key(w[1])) return "usage: export MONTH (YYYY-MM)\n";
    return export_csv(s.ledger, w[1]);
}

}  // namespace

std::string dispatch(Session& session, std::string_view line) {
    line = trim(line);
    if (line.empty() || line.front() == '#') return "";
    const auto words = split_words(line);
    const std::string& name = words[0];
    if (name == "add") return cmd_add(session, words);
    if (name == "budget") return cmd_budget(session, words);
    if (name == "report") return cmd_report(session, words);
    if (name == "export") return cmd_export(session, words);
    if (name == "import") {
        // The rest of the line is one CSV row, commas and quotes included.
        const auto r = import_csv(trim(line.substr(6)), session.ledger);
        return r.errors.empty() ? "imported " + std::to_string(r.imported) + "\n" : "error: " + r.errors.front() + "\n";
    }
    if (name == "help") return kHelp;
    return "unknown command '" + name + "' (try help)\n";
}

}  // namespace tally
