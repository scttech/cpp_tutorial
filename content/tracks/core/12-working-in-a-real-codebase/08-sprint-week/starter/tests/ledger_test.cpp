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

// TKT-1 goes here: a test that fails on today's code.
