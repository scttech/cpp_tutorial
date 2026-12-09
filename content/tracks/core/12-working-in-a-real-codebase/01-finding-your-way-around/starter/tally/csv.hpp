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

}  // namespace tally
