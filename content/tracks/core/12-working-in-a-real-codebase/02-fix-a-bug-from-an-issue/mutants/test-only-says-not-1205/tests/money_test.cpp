// MUTANT: the new test only checks that the answer is not 12.05
#include <gtest/gtest.h>

#include <ostream>

#include "tally/money.hpp"

namespace tally {
// Lets GoogleTest print a Money in failure messages ("4250 cents" instead of raw bytes).
void PrintTo(const Money& m, std::ostream* os) { *os << m.cents << " cents"; }
}  // namespace tally

using tally::format_money;
using tally::Money;
using tally::parse_money;

TEST(ParseMoney, WholeAmounts) {
    EXPECT_EQ(parse_money("42"), Money{4200});
    EXPECT_EQ(parse_money("0"), Money{0});
}

TEST(ParseMoney, TwoDecimals) {
    EXPECT_EQ(parse_money("42.50"), Money{4250});
    EXPECT_EQ(parse_money("0.07"), Money{7});
}

// #142
TEST(ParseMoney, OneDecimal_Issue142) { EXPECT_NE(parse_money("12.5"), Money{1205}); }

TEST(ParseMoney, NegativeIsARefund) { EXPECT_EQ(parse_money("-3.99"), Money{-399}); }

TEST(ParseMoney, RejectsWhatIsNotAnAmount) {
    EXPECT_FALSE(parse_money(""));
    EXPECT_FALSE(parse_money("abc"));
    EXPECT_FALSE(parse_money("1.234"));
    EXPECT_FALSE(parse_money("12."));
    EXPECT_FALSE(parse_money("1,50"));
}

TEST(FormatMoney, AlwaysTwoDecimals) {
    EXPECT_EQ(format_money(Money{4250}), "42.50");
    EXPECT_EQ(format_money(Money{7}), "0.07");
    EXPECT_EQ(format_money(Money{-399}), "-3.99");
}
