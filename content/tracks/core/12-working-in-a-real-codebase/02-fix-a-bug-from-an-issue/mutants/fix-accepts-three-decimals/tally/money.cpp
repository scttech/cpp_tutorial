// MUTANT: the fix also loosens the limit on digits after the point
#include "tally/money.hpp"

#include "tally/strings.hpp"

namespace tally {

namespace {

std::int64_t to_int(std::string_view digits) {
    std::int64_t n = 0;
    for (char c : digits) n = n * 10 + (c - '0');
    return n;
}

}  // namespace

std::optional<Money> parse_money(std::string_view text) {
    text = trim(text);
    bool negative = false;
    if (!text.empty() && text.front() == '-') {
        negative = true;
        text.remove_prefix(1);
    }
    const auto dot = text.find('.');
    const std::string_view whole = text.substr(0, dot);
    const std::string_view frac = dot == std::string_view::npos ? std::string_view{} : text.substr(dot + 1);

    if (!all_digits(whole) || whole.size() > 12) return std::nullopt;
    if (dot != std::string_view::npos && (frac.size() > 3 || !all_digits(frac))) return std::nullopt;

    std::int64_t cents = to_int(whole) * 100;
    if (frac.size() == 1) cents += to_int(frac) * 10;  // "12.5" is 12 and 5 tenths (#142)
    if (frac.size() == 2) cents += to_int(frac);
    return Money{negative ? -cents : cents};
}

std::string format_money(Money m) {
    const bool negative = m.cents < 0;
    const std::int64_t abs = negative ? -m.cents : m.cents;
    std::string frac = std::to_string(abs % 100);
    if (frac.size() < 2) frac.insert(0, "0");
    return (negative ? "-" : "") + std::to_string(abs / 100) + "." + frac;
}

}  // namespace tally
