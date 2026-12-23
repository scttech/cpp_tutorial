// MUTANT: appends the separator after every copy, including the last.
#include "repeat.hpp"

std::string repeat(const std::string& s, int times, const std::string& sep) {
    std::string out;
    for (int i = 0; i < times; ++i) {
        out += s;
        out += sep;
    }
    return out;
}
