#pragma once

#include <compare>
#include <optional>
#include <string>
#include <string_view>

namespace tally {

struct Date {
    int year = 1970;
    int month = 1;  // 1..12
    int day = 1;    // 1..31
    friend auto operator<=>(const Date&, const Date&) = default;
};

// Parses "YYYY-MM-DD" and rejects dates that do not exist (2026-02-30).
std::optional<Date> parse_date(std::string_view text);

// "2026-03-07"
std::string format_date(Date d);

// The month an expense is filed under: "2026-03".
std::string month_key(Date d);

// True for "YYYY-MM" with a month from 01 to 12.
bool is_month_key(std::string_view text);

}  // namespace tally
