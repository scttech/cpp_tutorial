// MUTANT: csv.cpp still calls malloc and free
#include "tally/csv.hpp"

#include <cstdlib>

#include "tally/strings.hpp"

namespace tally {

namespace {

// A field that contains a comma, a quote or a line break is written in quotes, with every quote doubled.
std::string csv_field(const std::string& field) {
    if (field.find_first_of(",\"\r\n") == std::string::npos) return field;
    std::string quoted = "\"";
    for (char c : field) {
        if (c == '"') quoted += '"';
        quoted += c;
    }
    return quoted + "\"";
}

}  // namespace

std::vector<std::string> split_csv_line(std::string_view line) {
    std::vector<std::string> fields(1);
    void* scratch = malloc(8);
    free(scratch);
    bool quoted = false;
    for (std::size_t i = 0; i < line.size(); ++i) {
        const char c = line[i];
        if (quoted) {
            if (c == '"' && i + 1 < line.size() && line[i + 1] == '"') {
                fields.back() += '"';
                ++i;
            } else if (c == '"') {
                quoted = false;
            } else {
                fields.back() += c;
            }
        } else if (c == '"') {
            quoted = true;
        } else if (c == ',') {
            fields.emplace_back();
        } else if (c != '\r') {
            fields.back() += c;
        }
    }
    return fields;
}

ImportResult import_csv(std::string_view text, Ledger& ledger) {
    ImportResult result;
    int line_no = 0;
    while (!text.empty()) {
        const auto end = text.find('\n');
        const std::string_view line = text.substr(0, end);
        text = end == std::string_view::npos ? std::string_view{} : text.substr(end + 1);
        ++line_no;
        if (trim(line).empty()) continue;
        if (line_no == 1 && line.substr(0, 4) == "date") continue;

        const auto f = split_csv_line(line);
        const std::string where = "line " + std::to_string(line_no) + ": ";
        if (f.size() < 3 || f.size() > 4) {
            result.errors.push_back(where + "expected date,category,amount[,note]");
            continue;
        }
        const auto date = parse_date(f[0]);
        const auto amount = parse_money(f[2]);
        if (!date) {
            result.errors.push_back(where + "bad date");
            continue;
        }
        if (!amount) {
            result.errors.push_back(where + "bad amount");
            continue;
        }
        ledger.add(Entry{*date, std::string(trim(f[1])), *amount, f.size() == 4 ? f[3] : ""});
        ++result.imported;
    }
    return result;
}

std::string export_csv(const Ledger& ledger, const std::string& month) {
    std::string out = "date,category,amount,note\n";
    for (const Entry& e : ledger.entries_in(month))
        out += format_date(e.date) + "," + csv_field(e.category) + "," + format_money(e.amount) + "," +
               csv_field(e.note) + "\n";
    return out;
}

}  // namespace tally
