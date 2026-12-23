#include "repeat.hpp"

std::string repeat(const std::string& s, int times, const std::string& sep) {
    std::string out;
    for (int i = 0; i < times; ++i) {
        if (i > 0) {
            out += sep;
        }
        out += s;
    }
    return out;
}
