#include <map>
#include <string>
#include <vector>

#include "zth_test.hpp"

namespace {

struct Answer {
    std::string path;      // as written: "tally/money.cpp"
    std::string function;  // last name only: "parse_money" (from "tally::Budget::check()" -> "check")
    std::string raw;
};

std::string trim(const std::string& s) {
    std::size_t a = s.find_first_not_of(" \t\r");
    if (a == std::string::npos) return "";
    std::size_t b = s.find_last_not_of(" \t\r");
    return s.substr(a, b - a + 1);
}

// "tally/budget.cpp:Budget::check()" -> {"tally/budget.cpp", "check"}. The path ends at the first ':' that is not part of "::".
Answer parse_answer(const std::string& text) {
    Answer a;
    a.raw = text;
    std::size_t cut = std::string::npos;
    for (std::size_t i = 0; i < text.size(); ++i) {
        if (text[i] != ':') continue;
        if (i + 1 < text.size() && text[i + 1] == ':') {
            ++i;
            continue;
        }
        cut = i;
        break;
    }
    if (cut == std::string::npos) {
        a.function = trim(text);
    } else {
        a.path = trim(text.substr(0, cut));
        a.function = trim(text.substr(cut + 1));
    }
    if (a.path.rfind("./", 0) == 0) a.path.erase(0, 2);
    if (auto p = a.function.find('('); p != std::string::npos) a.function = trim(a.function.substr(0, p));
    if (auto p = a.function.rfind("::"); p != std::string::npos) a.function = a.function.substr(p + 2);
    return a;
}

// Question number -> answer, from answers.txt. Lines starting with # are comments.
std::map<int, Answer> read_answers() {
    std::map<int, Answer> out;
    const std::string text = ::zth::read_file("answers.txt");
    std::size_t start = 0;
    while (start <= text.size()) {
        std::size_t end = text.find('\n', start);
        if (end == std::string::npos) end = text.size();
        const std::string line = trim(text.substr(start, end - start));
        start = end + 1;
        if (line.empty() || line[0] == '#') continue;
        std::size_t i = 0;
        int n = 0;
        while (i < line.size() && line[i] >= '0' && line[i] <= '9') n = n * 10 + (line[i++] - '0');
        if (i == 0 || i >= line.size() || line[i] != ':') continue;
        const std::string rest = trim(line.substr(i + 1));
        if (!rest.empty()) out[n] = parse_answer(rest);
    }
    return out;
}

struct Question {
    int n;
    std::string file;      // "tally/money.cpp"
    std::string function;  // "parse_money"
    // Wrong answers people often give, and a nudge for each (keyed by function name).
    std::vector<std::pair<std::string, std::string>> nudges;
};

const std::vector<Question>& questions() {
    static const std::vector<Question> q = {
        {1, "tally/money.cpp", "parse_money",
         {{"format_money", "format_money goes the other way: it turns an amount into text."},
          {"cmd_add", "cmd_add reads the amount, but it hands the text to another function to turn it into cents. Follow that call."}}},
        {2, "tally/commands.cpp", "dispatch",
         {{"main", "main reads the lines, but it does not look at them. Follow what it calls."},
          {"split_words", "split_words only cuts the line into words. Which function uses the first word to choose a command?"}}},
        {3, "tally/budget.cpp", "check",
         {{"monthly_report", "monthly_report prints the warnings, but it asks another function which categories are over. Follow that call."},
          {"limit_for", "limit_for only looks up a limit. Which function compares the spending with the limit?"},
          {"cmd_budget", "cmd_budget only sets a limit. Which function compares spending with it?"}}},
        {4, "tally/csv.cpp", "split_csv_line",
         {{"import_csv", "import_csv handles whole rows, but it hands each line to another function to split. Follow that call."},
          {"split_words", "split_words splits on spaces and knows nothing about quotes. Look at the CSV code."}}},
        {5, "tally/date.cpp", "is_leap",
         {{"days_in_month", "days_in_month gives February 29 days, but it asks another function whether the year is a leap year."},
          {"parse_date", "parse_date rejects the date, but the leap-year rule lives in a helper it calls (via another helper)."}}},
        {6, "tally/ledger.cpp", "total_by_category",
         {{"monthly_report", "monthly_report prints the totals. Where do the numbers it prints come from?"},
          {"total", "Ledger::total adds up the whole month. Which function gives a sum per category?"}}},
        {7, "tally/report.cpp", "monthly_report",
         {{"check", "That is Budget::check itself. The question asks who CALLS it."},
          {"dispatch", "dispatch does not call Budget::check directly. Search the .cpp files for 'check('."},
          {"cmd_report", "cmd_report does not call Budget::check directly; it calls a function that does."}}},
    };
    return q;
}

bool names_the_file(const std::string& written, const std::string& expected) {
    // Lenient for works and robust: "money.cpp", "tally/money.cpp" and the matching header all point at the right place.
    const std::string base = expected.substr(expected.rfind('/') + 1);
    const std::string header_base = base.substr(0, base.size() - 4) + ".hpp";
    const std::string header = expected.substr(0, expected.size() - 4) + ".hpp";
    return written == expected || written == base || written == header || written == header_base;
}

void check_question(int n) {
    const Question* q = nullptr;
    for (const Question& each : questions())
        if (each.n == n) q = &each;
    const auto answers = read_answers();
    auto it = answers.find(n);
    if (it == answers.end()) {
        ::zth::fail("Question " + std::to_string(n) + " has no answer yet. Write it after '" + std::to_string(n) + ":' in answers.txt.");
        return;
    }
    const Answer& a = it->second;
    if (a.path.empty()) {
        ::zth::fail("Answer " + std::to_string(n) + " ('" + a.raw + "') needs the file too: file:function, for example tally/money.cpp:format_money.");
        return;
    }
    if (a.function == q->function && names_the_file(a.path, q->file)) return;
    for (const auto& [wrong, nudge] : q->nudges)
        if (a.function == wrong) {
            ::zth::fail("Answer " + std::to_string(n) + " is not quite it. " + nudge);
            return;
        }
    if (a.function == q->function)
        ::zth::fail("Answer " + std::to_string(n) + " names the right function but the wrong file ('" + a.path + "'). Which file holds its body?");
    else
        ::zth::fail("Answer " + std::to_string(n) + " ('" + a.raw + "') is not the function that does this. Start from main.cpp, or from the README's map, and follow the calls.");
}

}  // namespace

ZTH_TEST("works", "1: where an amount is parsed") { check_question(1); }
ZTH_TEST("works", "2: where a command is chosen") { check_question(2); }
ZTH_TEST("works", "3: where the budget is checked") { check_question(3); }
ZTH_TEST("works", "4: where a CSV line is split") { check_question(4); }
ZTH_TEST("robust", "5: the leap-year rule (two calls deep)") { check_question(5); }
ZTH_TEST("robust", "6: the calculation, not the printing") { check_question(6); }
ZTH_TEST("robust", "7: the caller of Budget::check") { check_question(7); }

ZTH_TEST("clean", "Every answer gives the full path of the .cpp file, as a teammate could paste it") {
    const auto answers = read_answers();
    for (const Question& q : questions()) {
        auto it = answers.find(q.n);
        if (it == answers.end()) {
            ::zth::fail("Question " + std::to_string(q.n) + " has no answer yet.");
            return;
        }
        const Answer& a = it->second;
        if (a.function != q.function) continue;  // a wrong answer is the job of the works and robust tests
        if (a.path != q.file) {
            const bool header = a.path.size() > 4 && a.path.substr(a.path.size() - 4) == ".hpp";
            ::zth::fail("Answer " + std::to_string(q.n) + " says '" + a.path + "'. " +
                        (header ? "That header only declares the function; give the .cpp file that defines it."
                                : "Give the path from the top of the project, so nobody has to guess which " +
                                      a.path.substr(a.path.rfind('/') + 1) + " you mean."));
            return;
        }
    }
}
