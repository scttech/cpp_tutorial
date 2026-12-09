// MUTANT: the export has no tests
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

