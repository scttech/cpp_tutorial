// tally: reads commands from standard input, one per line. See README.md.
#include <iostream>
#include <string>

#include "tally/commands.hpp"

namespace {

// What runs when nothing is typed (Run with an empty input box).
const char* const kDemo[] = {
    "add 2026-03-02 groceries 42.50 weekly shop",
    "add 2026-03-05 transport 2.80",
    "add 2026-03-09 groceries 61.15",
    "add 2026-03-14 eating-out 18.40 lunch",
    "import 2026-03-20,groceries,57.30,\"market, cheese\"",
    "budget groceries 150",
    "report 2026-03",
};

}  // namespace

int main() {
    tally::Session session;
    std::string line;
    bool any = false;
    while (std::getline(std::cin, line)) {
        any = true;
        std::cout << tally::dispatch(session, line);
    }
    if (!any)
        for (const char* demo : kDemo) {
            std::cout << "> " << demo << "\n" << tally::dispatch(session, demo);
        }
}
