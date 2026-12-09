// CSV import for bank exports. Written in a hurry for 1.0: it works, and nobody likes reading it.
#include "tally/csv.hpp"

#include <cstdlib>
#include <cstring>

#include "tally/strings.hpp"

namespace tally {

std::vector<std::string> split_csv_line(std::string_view line) {
    std::vector<std::string> fields;
    char* buf = (char*)malloc(line.size() + 1);
    if (buf == NULL) return fields;
    int n = 0;
    int quoted = 0;
    int fields_seen = 0;
    for (int i = 0; i < (int)line.size(); i++) {
        char c = line[i];
        if (quoted) {
            if (c == '"' && i + 1 < (int)line.size() && line[i + 1] == '"') {
                buf[n++] = '"';
                i++;
            } else if (c == '"') {
                quoted = 0;
            } else {
                buf[n++] = c;
            }
        } else if (c == '"') {
            quoted = 1;
        } else if (c == ',') {
            fields.push_back(std::string(buf, n));
            n = 0;
        } else if (c != '\r') {
            buf[n++] = c;
        }
    }
    fields.push_back(std::string(buf, n));
    free(buf);
    return fields;
}

ImportResult import_csv(std::string_view text, Ledger& ledger) {
    ImportResult result;
    int line_no = 0;
    std::size_t pos = 0;
    while (pos < text.size()) {
        std::size_t end = text.find('\n', pos);
        if (end == std::string_view::npos) end = text.size();
        const std::string_view line = text.substr(pos, end - pos);
        pos = end + 1;
        line_no++;
        if (trim(line).empty()) continue;
        if (line_no == 1 && line.size() >= 4 && memcmp(line.data(), "date", 4) == 0) continue;

        const std::vector<std::string> f = split_csv_line(line);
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
        result.imported++;
    }
    return result;
}

// TKT-2: not written yet.
std::string export_csv(const Ledger& ledger, const std::string& month) {
    (void)ledger;
    (void)month;
    return "";
}

}  // namespace tally
