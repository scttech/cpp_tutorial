#pragma once

#include <string>
#include <string_view>
#include <vector>

#include "tally/ledger.hpp"

namespace tally {

// Splits one CSV line into fields. A field may be quoted ("lunch, with team"); "" inside quotes is one ".
std::vector<std::string> split_csv_line(std::string_view line);

struct ImportResult {
    int imported = 0;
    std::vector<std::string> errors;  // "line 3: bad amount"
};

// Imports rows of "date,category,amount,note". A first line starting with "date" is a header and skipped.
ImportResult import_csv(std::string_view text, Ledger& ledger);

// The expenses of one month ("2026-03") as CSV text: a header line, then one line per expense, oldest first, in the
// same format import_csv() reads, so that exporting and importing again gives back the same ledger. See BOARD.md,
// TKT-2.
std::string export_csv(const Ledger& ledger, const std::string& month);

}  // namespace tally
