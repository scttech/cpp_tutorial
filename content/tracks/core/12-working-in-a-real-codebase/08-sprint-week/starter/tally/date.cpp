#include "tally/date.hpp"

#include "tally/strings.hpp"

namespace tally {

namespace {

int number(std::string_view digits) {
    int n = 0;
    for (char c : digits) n = n * 10 + (c - '0');
    return n;
}

bool is_leap(int year) { return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0; }

int days_in_month(int year, int month) {
    switch (month) {
        case 2:
            return is_leap(year) ? 29 : 28;
        case 4:
        case 6:
        case 9:
        case 11:
            return 30;
        default:
            return 31;
    }
}

std::string two_digits(int n) { return (n < 10 ? "0" : "") + std::to_string(n); }

}  // namespace

std::optional<Date> parse_date(std::string_view text) {
    text = trim(text);
    if (text.size() != 10 || text[4] != '-' || text[7] != '-') return std::nullopt;
    const auto y = text.substr(0, 4), m = text.substr(5, 2), d = text.substr(8, 2);
    if (!all_digits(y) || !all_digits(m) || !all_digits(d)) return std::nullopt;
    Date date{number(y), number(m), number(d)};
    if (date.month < 1 || date.month > 12) return std::nullopt;
    if (date.day < 1 || date.day > days_in_month(date.year, date.month)) return std::nullopt;
    return date;
}

std::string format_date(Date d) { return std::to_string(d.year) + "-" + two_digits(d.month) + "-" + two_digits(d.day); }

std::string month_key(Date d) { return std::to_string(d.year) + "-" + two_digits(d.month); }

bool is_month_key(std::string_view text) {
    if (text.size() != 7 || text[4] != '-') return false;
    if (!all_digits(text.substr(0, 4)) || !all_digits(text.substr(5, 2))) return false;
    const int m = number(text.substr(5, 2));
    return m >= 1 && m <= 12;
}

}  // namespace tally
