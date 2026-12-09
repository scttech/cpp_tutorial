#include <gtest/gtest.h>

#include "tally/csv.hpp"
#include "tests/test_support.hpp"

using namespace tally;

TEST(SplitCsvLine, PlainFields) {
    const auto fields = split_csv_line("2026-03-02,groceries,42.50");
    ASSERT_EQ(fields.size(), 3u);
    EXPECT_EQ(fields[1], "groceries");
}

// TKT-3: what the reader does today, pinned down before the cleanup, quirks included.
TEST(SplitCsvLine, QuotesProtectCommasAndDoubledQuotesAreOne_Tkt3) {
    const auto fields = split_csv_line("a,\"b, c\",\"say \"\"hi\"\"\",d");
    ASSERT_EQ(fields.size(), 4u);
    EXPECT_EQ(fields[1], "b, c");
    EXPECT_EQ(fields[2], "say \"hi\"");
    EXPECT_EQ(fields[3], "d");
}

TEST(SplitCsvLine, EmptyFieldsAndALineEndingAreKept_Tkt3) {
    const auto fields = split_csv_line("a,,c,\r");
    ASSERT_EQ(fields.size(), 4u);
    EXPECT_EQ(fields[1], "");
    EXPECT_EQ(fields[3], "");
    EXPECT_EQ(split_csv_line("").size(), 1u);
}

TEST(SplitCsvLine, ALongFieldIsNotCut_Tkt3) {
    const std::string longer(5000, 'x');
    const auto fields = split_csv_line("a," + longer);
    ASSERT_EQ(fields.size(), 2u);
    EXPECT_EQ(fields[1].size(), 5000u);
}

TEST(ImportCsv, ARowIsAnExpense_Tkt3) {
    Ledger ledger;
    const ImportResult r = import_csv("2026-03-02,groceries,42.50,weekly shop\n", ledger);
    EXPECT_EQ(r.imported, 1);
    EXPECT_TRUE(r.errors.empty());
    ASSERT_EQ(ledger.entries().size(), 1u);
    EXPECT_EQ(ledger.entries()[0].amount, Money{4250});
    EXPECT_EQ(ledger.entries()[0].note, "weekly shop");
}

TEST(ImportCsv, TheHeaderBlankLinesAndALastLineWithoutNewlineAreHandled_Tkt3) {
    Ledger ledger;
    const ImportResult r = import_csv("date,category,amount,note\n\n2026-03-02,a,1.00\r\n2026-03-03,b,2.00", ledger);
    EXPECT_EQ(r.imported, 2);
    EXPECT_TRUE(r.errors.empty());
}

TEST(ImportCsv, ErrorsNameTheirLine_Tkt3) {
    Ledger ledger;
    const ImportResult r = import_csv(
        "date,category,amount,note\n2026-03-02,a,1.00\n2026-13-01,b,2.00\n2026-03-04,c,x\nonly,two\n", ledger);
    EXPECT_EQ(r.imported, 1);
    ASSERT_EQ(r.errors.size(), 3u);
    EXPECT_EQ(r.errors[0], "line 3: bad date");
    EXPECT_EQ(r.errors[1], "line 4: bad amount");
    EXPECT_EQ(r.errors[2], "line 5: expected date,category,amount[,note]");
}

TEST(ImportCsv, TheCategoryIsTrimmedButTheNoteIsNot_Tkt3) {
    Ledger ledger;
    import_csv("2026-03-02,  food  ,1.00, spaced \n", ledger);
    ASSERT_EQ(ledger.entries().size(), 1u);
    EXPECT_EQ(ledger.entries()[0].category, "food");
    EXPECT_EQ(ledger.entries()[0].note, " spaced ");
}
