#include <gtest/gtest.h>

#include <string>

#include "tally/commands.hpp"
#include "tally/csv.hpp"
#include "tests/test_support.hpp"

using namespace tally;

namespace {

Entry entry(int month, int day, const char* category, std::int64_t cents, const char* note) {
    return Entry{Date{2026, month, day}, category, Money{cents}, note};
}

}  // namespace

TEST(Export, AHeaderLineThenOneLinePerExpenseOldestFirst_Tkt2) {
    Ledger ledger;
    ledger.add(entry(3, 5, "transport", 280, ""));
    ledger.add(entry(3, 2, "groceries", 4250, "weekly shop"));
    EXPECT_EQ(export_csv(ledger, "2026-03"),
              "date,category,amount,note\n"
              "2026-03-02,groceries,42.50,weekly shop\n"
              "2026-03-05,transport,2.80,\n");
}

TEST(Export, OnlyTheRequestedMonth_Tkt2) {
    Ledger ledger;
    ledger.add(entry(2, 28, "rent", 90000, ""));
    ledger.add(entry(3, 1, "rent", 90000, ""));
    ledger.add(entry(4, 1, "rent", 90000, ""));
    EXPECT_EQ(export_csv(ledger, "2026-03"), "date,category,amount,note\n2026-03-01,rent,900.00,\n");
}

TEST(Export, AMonthWithNoExpensesIsJustTheHeader_Tkt2) {
    Ledger ledger;
    EXPECT_EQ(export_csv(ledger, "2026-03"), "date,category,amount,note\n");
}

TEST(Export, RefundsKeepTheirMinusSign_Tkt2) {
    Ledger ledger;
    ledger.add(entry(3, 9, "groceries", -1000, "returned cheese"));
    EXPECT_EQ(export_csv(ledger, "2026-03"),
              "date,category,amount,note\n2026-03-09,groceries,-10.00,returned cheese\n");
}

TEST(Export, AFieldWithACommaIsQuoted_Tkt2) {
    Ledger ledger;
    ledger.add(entry(3, 2, "food, drink", 1200, "lunch, with team"));
    EXPECT_EQ(export_csv(ledger, "2026-03"),
              "date,category,amount,note\n2026-03-02,\"food, drink\",12.00,\"lunch, with team\"\n");
}

TEST(Export, AQuoteInsideAFieldIsDoubled_Tkt2) {
    Ledger ledger;
    ledger.add(entry(3, 2, "books", 1500, "the \"red\" one"));
    EXPECT_EQ(export_csv(ledger, "2026-03"),
              "date,category,amount,note\n2026-03-02,books,15.00,\"the \"\"red\"\" one\"\n");
}

TEST(Export, ImportingTheExportGivesTheSameLedger_Tkt2) {
    Ledger original;
    original.add(entry(3, 2, "groceries", 4250, "weekly shop"));
    original.add(entry(3, 3, "food, drink", 1200, "lunch, with team"));
    original.add(entry(3, 4, "books", 1500, "the \"red\" one"));
    original.add(entry(3, 9, "groceries", -1000, ""));
    Ledger copy;
    const ImportResult r = import_csv(export_csv(original, "2026-03"), copy);
    EXPECT_TRUE(r.errors.empty());
    EXPECT_EQ(r.imported, 4);
    const auto a = original.entries_in("2026-03");
    const auto b = copy.entries_in("2026-03");
    ASSERT_EQ(a.size(), b.size());
    for (std::size_t i = 0; i < a.size(); ++i) {
        EXPECT_EQ(a[i].date, b[i].date);
        EXPECT_EQ(a[i].category, b[i].category);
        EXPECT_EQ(a[i].amount, b[i].amount);
        EXPECT_EQ(a[i].note, b[i].note);
    }
}

TEST(ExportCommand, PrintsTheCsvOfTheMonth_Tkt2) {
    Session s;
    dispatch(s, "add 2026-03-02 groceries 42.50 weekly shop");
    EXPECT_EQ(dispatch(s, "export 2026-03"), "date,category,amount,note\n2026-03-02,groceries,42.50,weekly shop\n");
}

TEST(ExportCommand, NeedsAMonth_Tkt2) {
    Session s;
    EXPECT_EQ(dispatch(s, "export"), "usage: export MONTH (YYYY-MM)\n");
    EXPECT_EQ(dispatch(s, "export 2026-13"), "usage: export MONTH (YYYY-MM)\n");
    EXPECT_EQ(dispatch(s, "export 2026-03 extra"), "usage: export MONTH (YYYY-MM)\n");
}

TEST(ExportCommand, IsListedInHelpAndTheOtherCommandsAreStillThere_Tkt2) {
    Session s;
    const std::string help = dispatch(s, "help");
    EXPECT_NE(help.find("export MONTH"), std::string::npos);
    for (const char* name : {"add DATE", "budget CATEGORY", "report MONTH", "import CSV-LINE", "help "})
        EXPECT_NE(help.find(name), std::string::npos) << name;
}
