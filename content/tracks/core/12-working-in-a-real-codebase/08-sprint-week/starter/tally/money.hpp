#pragma once

#include <compare>
#include <cstdint>
#include <optional>
#include <string>
#include <string_view>

namespace tally {

// An amount of money in whole cents. Negative amounts are refunds.
struct Money {
    std::int64_t cents = 0;
    friend auto operator<=>(const Money&, const Money&) = default;
};

inline Money operator+(Money a, Money b) { return Money{a.cents + b.cents}; }
inline Money operator-(Money a, Money b) { return Money{a.cents - b.cents}; }
inline Money& operator+=(Money& a, Money b) {
    a.cents += b.cents;
    return a;
}

// Parses an amount as the user types it: "42", "42.50", "-3.99".
// At most two digits after the point. Returns nullopt for anything else.
std::optional<Money> parse_money(std::string_view text);

// "42.50", "-3.99", "0.07".
std::string format_money(Money m);

}  // namespace tally
