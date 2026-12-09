// Hidden checks of YOUR tally/money.cpp, and of how the fix reaches the user through the rest of tally.
#include <optional>
#include <string>
#include <vector>

#include "tally/commands.hpp"
#include "tally/money.hpp"
#include "zth_test.hpp"

using tally::Money;
using tally::parse_money;

namespace {

std::string show(const std::optional<Money>& m) { return m ? std::to_string(m->cents) + " cents" : "nullopt (rejected)"; }

void expect_cents(const char* text, long long cents) {
    const auto got = parse_money(text);
    if (!got || got->cents != cents)
        ::zth::fail(std::string("parse_money(\"") + text + "\") gave " + show(got) + ", expected " + std::to_string(cents) + " cents.");
}

void expect_rejected(const char* text) {
    const auto got = parse_money(text);
    if (got) ::zth::fail(std::string("parse_money(\"") + text + "\") should be rejected, but gave " + show(got) + ".");
}

std::string test_file() { return ::zth::read_file("tests/money_test.cpp"); }

}  // namespace

ZTH_TEST("works", "Your fix: one decimal means tenths (\"12.5\" is 12.50)") {
    expect_cents("12.5", 1250);
    expect_cents("4.9", 490);
    expect_cents("0.5", 50);
    expect_cents("100.1", 10010);
}

ZTH_TEST("works", "Your fix keeps whole amounts and two decimals working") {
    expect_cents("12", 1200);
    expect_cents("0", 0);
    expect_cents("42.50", 4250);
    expect_cents("0.07", 7);
    expect_cents("1.05", 105);
    expect_cents("-3.99", -399);
}

ZTH_TEST("robust", "Your fix: negative amounts with one decimal, and the amounts that must still be rejected") {
    expect_cents("-2.5", -250);
    expect_cents("-0.5", -50);
    expect_cents("9.9", 990);
    expect_rejected("");
    expect_rejected("-");
    expect_rejected("12.");
    expect_rejected(".5");
    expect_rejected("1.234");
    expect_rejected("1,5");
    expect_rejected("12.5x");
}

ZTH_TEST("robust", "The issue's own steps now work: typing 12.5 and importing a bank row with 4.9") {
    tally::Session s;
    const std::string added = tally::dispatch(s, "add 2026-03-01 coffee 12.5");
    if (added.rfind("added 12.50 to coffee", 0) != 0) {
        ::zth::fail("\"add 2026-03-01 coffee 12.5\" printed: " + added);
        return;
    }
    tally::dispatch(s, "import 2026-03-04,groceries,4.9,market");
    const auto totals = s.ledger.total_by_category("2026-03");
    auto it = totals.find("groceries");
    if (it == totals.end() || it->second.cents != 490)
        ::zth::fail("importing \"2026-03-04,groceries,4.9,market\" recorded " + (it == totals.end() ? std::string("nothing") : std::to_string(it->second.cents) + " cents") +
                    " instead of 490 cents.");
}

ZTH_TEST("clean", "The tests that were already there are all still there") {
    const std::string code = ::zth::strip_comments_and_literals(test_file());
    for (const char* name : {"WholeAmounts", "TwoDecimals", "NegativeIsARefund", "RejectsWhatIsNotAnAmount", "AlwaysTwoDecimals"})
        if (::zth::find_word(code, name).empty()) {
            ::zth::fail(std::string("The test ") + name + " is gone from tests/money_test.cpp. Existing tests protect behaviour other people rely on: keep them.");
            return;
        }
}

ZTH_TEST("clean", "Your new test says which issue it is for (#142), in its name or a comment next to it") {
    const std::string text = test_file();
    if (text.find("142") == std::string::npos)
        ::zth::fail("Nothing in tests/money_test.cpp mentions 142. Name the issue (OneDecimal_Issue142, or a comment '// #142: ...') so the next reader knows why the test exists.");
}
