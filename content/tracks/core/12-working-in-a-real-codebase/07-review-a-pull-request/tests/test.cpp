// Hidden checks of YOUR review.txt. Nothing here compiles or runs the pull request: the review is read as text.
//
// A comment is a line "file:line: kind: text". It counts for a problem in the pull request when
//   - it names the right file,
//   - its line is on (or near) the lines of the problem, in the NEW version of the file (the + side of the diff), and
//   - its kind fits (a bug can also be reported as a risk, and the other way round; a missing test must be a "test").
// The wording does not matter. One comment counts for one problem, and one problem is counted once.
#include <algorithm>
#include <cctype>
#include <functional>
#include <string>
#include <vector>

#include "zth_test.hpp"

namespace {

struct Comment {
    std::string file;
    int line = 0;
    std::string kind;
    std::string text;
};

struct Review {
    std::vector<Comment> comments;
    std::vector<std::string> malformed;  // lines that look like comments but cannot be read
    std::string verdict;                 // "" when there is none
};

std::string trim(const std::string& s) {
    std::size_t a = 0, b = s.size();
    while (a < b && std::isspace(static_cast<unsigned char>(s[a]))) ++a;
    while (b > a && std::isspace(static_cast<unsigned char>(s[b - 1]))) --b;
    return s.substr(a, b - a);
}

std::string lower(std::string s) {
    for (char& c : s) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
    return s;
}

bool valid_kind(const std::string& k) { return k == "bug" || k == "risk" || k == "test" || k == "question" || k == "nit"; }

const Review& review() {
    static const Review r = [] {
        Review out;
        const std::string text = ::zth::read_file("review.txt");
        std::size_t pos = 0;
        while (pos <= text.size()) {
            std::size_t eol = text.find('\n', pos);
            if (eol == std::string::npos) eol = text.size();
            const std::string line = trim(text.substr(pos, eol - pos));
            pos = eol + 1;
            if (line.empty() || line[0] == '#') continue;
            if (lower(line).rfind("verdict:", 0) == 0) {
                out.verdict = lower(trim(line.substr(8)));
                continue;
            }
            const std::size_t c1 = line.find(':');
            const std::size_t c2 = c1 == std::string::npos ? c1 : line.find(':', c1 + 1);
            const std::size_t c3 = c2 == std::string::npos ? c2 : line.find(':', c2 + 1);
            if (c3 == std::string::npos) {
                out.malformed.push_back(line);
                continue;
            }
            Comment c;
            c.file = trim(line.substr(0, c1));
            if (c.file.rfind("b/", 0) == 0) c.file = c.file.substr(2);
            if (c.file.rfind("./", 0) == 0) c.file = c.file.substr(2);
            const std::string number = trim(line.substr(c1 + 1, c2 - c1 - 1));
            c.kind = lower(trim(line.substr(c2 + 1, c3 - c2 - 1)));
            c.text = trim(line.substr(c3 + 1));
            const bool digits = !number.empty() && std::all_of(number.begin(), number.end(), [](char ch) { return std::isdigit(static_cast<unsigned char>(ch)) != 0; });
            if (!digits || number.size() > 6 || !valid_kind(c.kind)) {
                out.malformed.push_back(line);
                continue;
            }
            c.line = std::stoi(number);
            out.comments.push_back(c);
        }
        return out;
    }();
    return r;
}

// ---- the problems that are in the pull request (line numbers are those of the new files in PR.diff) ----
struct Range {
    const char* file;
    int lo, hi;
};
struct Problem {
    const char* name;
    std::vector<const char*> kinds;
    std::vector<Range> where;
    const char* hint;  // what to look at, without saying where the problem is
};

const std::vector<Problem>& problems() {
    static const std::vector<Problem> p = {
        {"the wait is in the wrong unit", {"bug", "risk"}, {{"beacon/agent.cpp", 18, 20}},
         "Check the unit of the number given to wait_ms: read what the function promises in transport.hpp, and then the value agent.cpp passes."},
        {"the wait grows without a limit", {"bug", "risk"}, {{"beacon/agent.cpp", 16, 21}},
         "Follow the delay through five, fifty and a hundred retries (the config allows up to 100). What happens to the number?"},
        {"a retry_ms of 0 is allowed", {"bug", "risk"}, {{"beacon/config.cpp", 62, 64}, {"beacon/config.hpp", 14, 14}},
         "Look at the lowest value the config accepts for the new settings, and what the delay does when it starts there."},
        {"the batch is dropped after the last try", {"bug", "risk"}, {{"beacon/agent.cpp", 11, 13}, {"beacon/agent.cpp", 22, 23}},
         "Read the description of the PR again, then see what happens to the readings when every try fails."},
        {"a new pure virtual function breaks other Transport implementations", {"risk", "bug"}, {{"beacon/transport.hpp", 14, 15}},
         "Who else implements Transport? (Search the whole project and read README.md.) What happens to them when the interface grows?"},
        {"the failure path has no test", {"test"}, {{"tests/agent_test.cpp", 1, 20}},
         "Look at what the new test file covers. Which case is the point of the whole change, and is it tested?"},
    };
    return p;
}

bool fits(const Comment& c, const Problem& p) {
    if (std::find_if(p.kinds.begin(), p.kinds.end(), [&](const char* k) { return c.kind == k; }) == p.kinds.end()) return false;
    for (const Range& r : p.where)
        if (c.file == r.file && c.line >= r.lo && c.line <= r.hi) return true;
    return false;
}

struct Matching {
    std::vector<int> problem_of_comment;  // -1: the comment matches no problem
    std::vector<bool> found;              // per problem
};

// A maximum matching between comments and problems (small: simple augmenting paths).
const Matching& matching() {
    static const Matching m = [] {
        const Review& r = review();
        const auto& ps = problems();
        Matching out;
        out.problem_of_comment.assign(r.comments.size(), -1);
        out.found.assign(ps.size(), false);
        std::vector<int> owner(ps.size(), -1);  // problem -> comment
        std::function<bool(int, std::vector<bool>&)> try_comment = [&](int ci, std::vector<bool>& seen) {
            for (std::size_t pi = 0; pi < ps.size(); ++pi) {
                if (seen[pi] || !fits(r.comments[ci], ps[pi])) continue;
                seen[pi] = true;
                if (owner[pi] < 0 || try_comment(owner[pi], seen)) {
                    owner[pi] = ci;
                    return true;
                }
            }
            return false;
        };
        for (std::size_t ci = 0; ci < r.comments.size(); ++ci) {
            std::vector<bool> seen(ps.size(), false);
            try_comment(static_cast<int>(ci), seen);
        }
        for (std::size_t pi = 0; pi < ps.size(); ++pi) {
            if (owner[pi] >= 0) {
                out.found[pi] = true;
                out.problem_of_comment[owner[pi]] = static_cast<int>(pi);
            }
        }
        return out;
    }();
    return m;
}

bool is_claim(const Comment& c) { return c.kind == "bug" || c.kind == "risk" || c.kind == "test"; }

// A comment that matches no problem but sits on a line the PR only renamed.
bool on_the_rename(const Comment& c) { return c.file == "beacon/config.cpp" && c.line >= 32 && c.line <= 35; }

void expect_found(std::size_t index) {
    if (!matching().found[index]) ::zth::fail(std::string("Not found yet: ") + problems()[index].name + ". " + problems()[index].hint);
}

}  // namespace

// ================================================ Works =======================================================
ZTH_TEST("works", "review.txt: every comment is written as file:line: kind: text") {
    const Review& r = review();
    if (!r.malformed.empty())
        ::zth::fail("This line cannot be read: \"" + r.malformed.front().substr(0, 80) + "\". Write file:line: kind: comment, with a kind of bug, risk, test, question or nit, for example beacon/agent.cpp:19: bug: the unit is wrong.");
    else if (r.comments.empty())
        ::zth::fail("review.txt has no comments yet. Read PR.md and PR.diff, then add one line per problem: file:line: kind: comment.");
}

ZTH_TEST("works", "You asked for changes: a pull request with real bugs is not approved") {
    const Review& r = review();
    if (r.verdict.empty())
        ::zth::fail("There is no verdict. End the review with a line: verdict: approve or verdict: request-changes.");
    else if (r.verdict != "request-changes")
        ::zth::fail("Your verdict is \"" + r.verdict + "\". If you found bugs, approving is wrong: the author must fix them first. Write verdict: request-changes.");
}

ZTH_TEST("works", "You found at least three of the four bugs") {
    int bugs = 0;
    for (std::size_t i = 0; i < 4; ++i)
        if (matching().found[i]) ++bugs;
    if (bugs < 3) {
        std::string message = "You found " + std::to_string(bugs) + " of the four bugs in this change. Read the new code in PR.diff line by line and ask of each: what if this goes wrong?";
        for (std::size_t i = 0; i < 4; ++i)
            if (!matching().found[i]) {
                message += std::string(" Not found yet: ") + problems()[i].name + ". " + problems()[i].hint;
                break;
            }
        ::zth::fail(message);
    }
}

// ================================================ Robust ======================================================
ZTH_TEST("robust", "Bug: the wait is in the wrong unit") { expect_found(0); }
ZTH_TEST("robust", "Bug: the wait grows without a limit") { expect_found(1); }
ZTH_TEST("robust", "Bug: a retry_ms of 0 is allowed") { expect_found(2); }
ZTH_TEST("robust", "Bug: the batch is dropped after the last try") { expect_found(3); }
ZTH_TEST("robust", "Risk: a new pure virtual function breaks the other Transport implementations") { expect_found(4); }
ZTH_TEST("robust", "Test: the failure path, the point of the change, has no test") { expect_found(5); }

// ================================================ Clean: a good review is precise =============================
ZTH_TEST("clean", "At most two comments claim a problem that is not there") {
    if (review().comments.empty()) {
        ::zth::fail("There are no comments to judge yet.");
        return;
    }
    const Review& r = review();
    int off = 0;
    for (std::size_t i = 0; i < r.comments.size(); ++i)
        if (is_claim(r.comments[i]) && matching().problem_of_comment[i] < 0) ++off;
    if (off > 2)
        ::zth::fail(std::to_string(off) + " of your bug, risk and test comments match no real problem. A review that flags everything teaches the author to ignore it. Keep the comments for what you can explain.");
}

ZTH_TEST("clean", "A line that only renames a variable is not reported as a bug") {
    if (review().comments.empty()) {
        ::zth::fail("There are no comments to judge yet.");
        return;
    }
    const Review& r = review();
    for (std::size_t i = 0; i < r.comments.size(); ++i)
        if ((r.comments[i].kind == "bug" || r.comments[i].kind == "risk") && on_the_rename(r.comments[i]) && matching().problem_of_comment[i] < 0)
            ::zth::fail("beacon/config.cpp:" + std::to_string(r.comments[i].line) + " only renames a local variable (eol to line_end): the behaviour is the same. Check what changed before you call it a bug.");
}

ZTH_TEST("clean", "Each comment says what is wrong, not just that something is") {
    if (review().comments.empty()) {
        ::zth::fail("There are no comments to judge yet.");
        return;
    }
    const Review& r = review();
    for (const Comment& c : r.comments)
        if (c.text.size() < 25) {
            ::zth::fail(c.file + ":" + std::to_string(c.line) + " says \"" + c.text + "\". A useful comment says what is wrong, why it matters, and what to do about it.");
            return;
        }
}
