#include <gtest/gtest.h>

#include "tally/ledger.hpp"
#include "tests/test_support.hpp"

using namespace tally;

namespace {

Entry expense(int day, const char* category, std::int64_t cents) {
    return Entry{Date{2026, 3, day}, category, Money{cents}, ""};
}

}  // namespace

TEST(Ledger, TheTotalOfTwoExpenses) {
    Ledger ledger;
    ledger.add(expense(2, "groceries", 4250));
    ledger.add(expense(5, "transport", 280));
    EXPECT_EQ(ledger.total("2026-03"), Money{4530});
}

// TKT-1: the report total left out refunds. A refund is a negative amount and counts like any other.
TEST(Ledger, ARefundReducesTheTotal_Tkt1) {
    Ledger ledger;
    ledger.add(expense(2, "groceries", 4250));
    ledger.add(expense(9, "groceries", -1000));
    EXPECT_EQ(ledger.total("2026-03"), Money{3250});
}

TEST(Ledger, TheTotalIsTheSumOfTheCategoryTotals_Tkt1) {
    Ledger ledger;
    ledger.add(expense(2, "groceries", 4250));
    ledger.add(expense(3, "transport", 280));
    ledger.add(expense(9, "transport", -500));
    Money sum;
    for (const auto& [category, amount] : ledger.total_by_category("2026-03")) sum += amount;
    EXPECT_EQ(ledger.total("2026-03"), sum);
    EXPECT_EQ(ledger.total("2026-03"), Money{4030});
}

TEST(Ledger, AMonthWithMoreRefundsThanExpensesHasANegativeTotal_Tkt1) {
    Ledger ledger;
    ledger.add(expense(2, "gifts", 1000));
    ledger.add(expense(20, "gifts", -2500));
    EXPECT_EQ(ledger.total("2026-03"), Money{-1500});
}

TEST(Ledger, ARefundThatCancelsAnExpenseGivesZero_Tkt1) {
    Ledger ledger;
    ledger.add(expense(2, "gifts", 1000));
    ledger.add(expense(3, "gifts", -1000));
    EXPECT_EQ(ledger.total("2026-03"), Money{0});
}

TEST(Ledger, OtherMonthsDoNotCount_Tkt1) {
    Ledger ledger;
    ledger.add(expense(2, "gifts", 1000));
    ledger.add(Entry{Date{2026, 4, 1}, "gifts", Money{-700}, ""});
    EXPECT_EQ(ledger.total("2026-03"), Money{1000});
    EXPECT_EQ(ledger.total("2026-04"), Money{-700});
}
