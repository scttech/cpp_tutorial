#include <gtest/gtest.h>

#include "tally/csv.hpp"
#include "tests/test_support.hpp"

using namespace tally;

TEST(SplitCsvLine, PlainFields) {
    const auto fields = split_csv_line("2026-03-02,groceries,42.50");
    ASSERT_EQ(fields.size(), 3u);
    EXPECT_EQ(fields[1], "groceries");
}

// TKT-3 goes here: tests that pin down what the CSV reader does today, before you clean it up.
