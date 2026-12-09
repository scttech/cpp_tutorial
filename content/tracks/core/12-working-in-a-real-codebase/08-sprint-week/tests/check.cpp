// Hidden CI checks of YOUR tally: the three tickets, the commands that must not change, and your changelog.
// (The CI gate also runs clang-tidy and clang-format on your files, and fails on any compiler warning.)
#include <cctype>
#include <string>
#include <vector>

#include "tally/commands.hpp"
#include "tally/csv.hpp"
#include "tally/ledger.hpp"
#include "tally/report.hpp"
#include "zth_test.hpp"

using namespace tally;

namespace {

Entry entry(int month, int day, const char* category, std::int64_t cents, const char* note = "") {
    return Entry{Date{2026, month, day}, category, Money{cents}, note};
}

std::string code_of(const char* file) { return ::zth::strip_comments_and_literals(::zth::read_file(file)); }

void expect_text(const std::string& what, const std::string& got, const std::string& want) {
    if (got != want) ::zth::fail(what + " gave\n" + got + "but it must give\n" + want);
}

}  // namespace

// ================================================ TKT-1: the report total ===================================
ZTH_TEST("works", "TKT-1: a refund reduces the total of the month") {
    Ledger ledger;
    ledger.add(entry(3, 2, "groceries", 4250));
    ledger.add(entry(3, 9, "groceries", -1000));
    ZTH_EXPECT_EQ(ledger.total("2026-03").cents, std::int64_t{3250});
}

ZTH_TEST("works", "TKT-1: the total line of the report matches the category lines") {
    Ledger ledger;
    ledger.add(entry(3, 2, "groceries", 4250));
    ledger.add(entry(3, 3, "transport", 280));
    ledger.add(entry(3, 9, "transport", -500));
    expect_text("The report", monthly_report(ledger, Budget{}, "2026-03"),
                "Report for 2026-03\n"
                "  groceries          42.50\n"
                "  transport          -2.20\n"
                "  total              40.30\n");
}

ZTH_TEST("robust", "TKT-1: a month with more refunds than expenses has a negative total, and exact cancellation gives zero") {
    Ledger ledger;
    ledger.add(entry(3, 2, "gifts", 1000));
    ledger.add(entry(3, 20, "gifts", -2500));
    ledger.add(entry(4, 1, "gifts", 500));
    ledger.add(entry(4, 2, "gifts", -500));
    ZTH_EXPECT_EQ(ledger.total("2026-03").cents, std::int64_t{-1500});
    ZTH_EXPECT_EQ(ledger.total("2026-04").cents, std::int64_t{0});
    ZTH_EXPECT_EQ(ledger.total("2026-05").cents, std::int64_t{0});
}

// ================================================ TKT-2: export =============================================
ZTH_TEST("works", "TKT-2: export_csv gives a header and one line per expense of the month, oldest first") {
    Ledger ledger;
    ledger.add(entry(3, 5, "transport", 280));
    ledger.add(entry(3, 2, "groceries", 4250, "weekly shop"));
    ledger.add(entry(4, 1, "rent", 90000));
    expect_text("export_csv", export_csv(ledger, "2026-03"),
                "date,category,amount,note\n"
                "2026-03-02,groceries,42.50,weekly shop\n"
                "2026-03-05,transport,2.80,\n");
}

ZTH_TEST("works", "TKT-2: the export command prints it, and help lists the command") {
    Session s;
    dispatch(s, "add 2026-03-02 groceries 42.50 weekly shop");
    expect_text("export 2026-03", dispatch(s, "export 2026-03"), "date,category,amount,note\n2026-03-02,groceries,42.50,weekly shop\n");
    const std::string help = dispatch(s, "help");
    if (help.find("export") == std::string::npos) ::zth::fail("help does not mention the export command.");
}

ZTH_TEST("works", "TKT-2: the commands that were there keep printing exactly what they printed") {
    Session s;
    expect_text("add", dispatch(s, "add 2026-03-02 groceries 42.50 weekly shop"), "added 42.50 to groceries on 2026-03-02\n");
    expect_text("budget", dispatch(s, "budget groceries 30"), "budget for groceries is 30.00 a month\n");
    expect_text("report", dispatch(s, "report 2026-03"),
                "Report for 2026-03\n"
                "  groceries          42.50  of 30.00\n"
                "  total              42.50\n"
                "  ! groceries is over budget by 12.50\n");
    expect_text("import", dispatch(s, "import 2026-03-03,transport,2.80"), "imported 1\n");
    expect_text("unknown command", dispatch(s, "frobnicate"), "unknown command 'frobnicate' (try help)\n");
    const std::string help = dispatch(s, "help");
    for (const char* line : {"  add DATE CATEGORY AMOUNT [NOTE...]   record an expense (DATE is YYYY-MM-DD)\n",
                             "  budget CATEGORY AMOUNT               set a monthly limit\n",
                             "  report MONTH                         totals for a month (MONTH is YYYY-MM)\n",
                             "  import CSV-LINE                      add one row of a bank export\n"})
        if (help.find(line) == std::string::npos) ::zth::fail(std::string("help lost or changed the line: ") + line);
}

ZTH_TEST("robust", "TKT-2: commas and quotes are quoted the way import reads them") {
    Ledger ledger;
    ledger.add(entry(3, 2, "food, drink", 1200, "lunch, with team"));
    ledger.add(entry(3, 3, "books", 1500, "the \"red\" one"));
    expect_text("export_csv", export_csv(ledger, "2026-03"),
                "date,category,amount,note\n"
                "2026-03-02,\"food, drink\",12.00,\"lunch, with team\"\n"
                "2026-03-03,books,15.00,\"the \"\"red\"\" one\"\n");
}

ZTH_TEST("robust", "TKT-2: exporting and importing again gives back the same expenses, refunds included") {
    Ledger original;
    original.add(entry(3, 2, "groceries", 4250, "weekly shop"));
    original.add(entry(3, 3, "food, drink", 1200, "lunch, with team"));
    original.add(entry(3, 4, "books", 1500, "the \"red\" one"));
    original.add(entry(3, 9, "groceries", -1000));
    original.add(entry(3, 9, "gifts", 5, "a \"quoted\", odd note"));
    Ledger copy;
    const ImportResult r = import_csv(export_csv(original, "2026-03"), copy);
    ZTH_EXPECT_TRUE(r.errors.empty());
    ZTH_EXPECT_EQ(r.imported, 5);
    const auto a = original.entries_in("2026-03");
    const auto b = copy.entries_in("2026-03");
    ZTH_EXPECT_EQ(a.size(), b.size());
    for (std::size_t i = 0; i < a.size() && i < b.size(); ++i)
        if (!(a[i].date == b[i].date) || a[i].category != b[i].category || a[i].amount.cents != b[i].amount.cents || a[i].note != b[i].note)
            ::zth::fail("Expense " + std::to_string(i + 1) + " did not survive export + import: " + export_csv(original, "2026-03"));
}

ZTH_TEST("robust", "TKT-2: an empty month is only the header, and the command refuses a bad month") {
    Session s;
    expect_text("export of an empty month", dispatch(s, "export 2026-03"), "date,category,amount,note\n");
    for (const char* bad : {"export", "export 2026-13", "export March", "export 2026-03 2026-04"})
        expect_text(bad, dispatch(s, bad), "usage: export MONTH (YYYY-MM)\n");
}

// ================================================ TKT-3: the CSV reader ======================================
ZTH_TEST("works", "TKT-3: split_csv_line behaves exactly as before") {
    const auto f = split_csv_line("a,\"b, c\",\"say \"\"hi\"\"\",,d\r");
    ZTH_EXPECT_EQ(f.size(), std::size_t{5});
    if (f.size() == 5) {
        ZTH_EXPECT_EQ(f[0], std::string("a"));
        ZTH_EXPECT_EQ(f[1], std::string("b, c"));
        ZTH_EXPECT_EQ(f[2], std::string("say \"hi\""));
        ZTH_EXPECT_EQ(f[3], std::string(""));
        ZTH_EXPECT_EQ(f[4], std::string("d"));
    }
    ZTH_EXPECT_EQ(split_csv_line("").size(), std::size_t{1});
    ZTH_EXPECT_EQ(split_csv_line(",").size(), std::size_t{2});
}

ZTH_TEST("works", "TKT-3: import_csv imports the same rows and reports the same errors as before") {
    Ledger ledger;
    const ImportResult r = import_csv("date,category,amount,note\n2026-03-02,  food ,4.50, a note \n\n2026-13-01,b,2.00\n2026-03-04,c,x\nonly,two\n2026-03-05,d,1.00,e,f\n2026-03-06,z,9.99", ledger);
    ZTH_EXPECT_EQ(r.imported, 2);
    ZTH_EXPECT_EQ(r.errors.size(), std::size_t{4});
    if (r.errors.size() == 4) {
        ZTH_EXPECT_EQ(r.errors[0], std::string("line 4: bad date"));
        ZTH_EXPECT_EQ(r.errors[1], std::string("line 5: bad amount"));
        ZTH_EXPECT_EQ(r.errors[2], std::string("line 6: expected date,category,amount[,note]"));
        ZTH_EXPECT_EQ(r.errors[3], std::string("line 7: expected date,category,amount[,note]"));
    }
    ZTH_EXPECT_EQ(ledger.entries().size(), std::size_t{2});
    if (ledger.entries().size() == 2) {
        ZTH_EXPECT_EQ(ledger.entries()[0].category, std::string("food"));
        ZTH_EXPECT_EQ(ledger.entries()[0].note, std::string(" a note "));
        ZTH_EXPECT_EQ(ledger.entries()[1].amount.cents, std::int64_t{999});
    }
}

ZTH_TEST("robust", "TKT-3: very long fields and many rows are handled (nothing is cut or overrun)") {
    const std::string longer(100000, 'x');
    const auto f = split_csv_line("a," + longer + ",c");
    ZTH_EXPECT_EQ(f.size(), std::size_t{3});
    if (f.size() == 3) ZTH_EXPECT_EQ(f[1].size(), std::size_t{100000});
    std::string many;
    for (int i = 0; i < 2000; ++i) many += "2026-03-01,cat,1.00\r\n";
    Ledger ledger;
    ZTH_EXPECT_EQ(import_csv(many, ledger).imported, 2000);
    Ledger none;
    ZTH_EXPECT_EQ(import_csv("", none).imported, 0);
    ZTH_EXPECT_EQ(import_csv("date,category,amount,note", none).imported, 0);
}

// ================================================ Clean: the code is up to the team standard =================
ZTH_TEST("clean", "TKT-3: csv.cpp has no malloc/free, NULL, C string functions or C-style casts left") {
    const std::string code = code_of("tally/csv.cpp");
    for (const char* w : {"malloc", "calloc", "realloc", "free", "NULL", "strcpy", "strncpy", "strcmp", "strncmp", "memcmp", "memcpy", "sprintf", "snprintf"})
        if (!::zth::find_word(code, w).empty()) ::zth::fail(std::string("tally/csv.cpp still uses ") + w + ". Use std::string, std::string_view and the standard containers.");
    std::string squeezed;
    for (char c : code)
        if (!std::isspace(static_cast<unsigned char>(c))) squeezed += c;
    for (const char* cast : {"(char*)", "(int)", "(double)", "(long)", "(unsigned)", "(size_t)", "(std::size_t)"})
        if (squeezed.find(cast) != std::string::npos) ::zth::fail(std::string("tally/csv.cpp still has the C-style cast ") + cast + ". Use static_cast, or better, no cast.");
}

ZTH_TEST("clean", "The code has no NOLINT comments and no unused variables left behind") {
    for (const char* file : {"tally/csv.cpp", "tally/ledger.cpp", "tally/commands.cpp"})
        if (::zth::read_file(file).find("NOLINT") != std::string::npos) ::zth::fail(std::string(file) + " has a NOLINT comment. Fix what the analyzer found.");
}

ZTH_TEST("clean", "CHANGELOG.md has a line for each ticket that says what changed") {
    const std::string text = ::zth::read_file("CHANGELOG.md");
    for (const char* id : {"TKT-1", "TKT-2", "TKT-3"}) {
        const std::string marker = std::string("- ") + id + ":";
        const std::size_t p = text.find(marker);
        if (p == std::string::npos) {
            ::zth::fail(std::string("CHANGELOG.md has no line starting with \"") + marker + "\".");
            continue;
        }
        std::size_t eol = text.find('\n', p);
        if (eol == std::string::npos) eol = text.size();
        if (eol - p - marker.size() < 15) ::zth::fail(std::string("The ") + id + " line of CHANGELOG.md says too little. Write what changed for the user.");
    }
}
