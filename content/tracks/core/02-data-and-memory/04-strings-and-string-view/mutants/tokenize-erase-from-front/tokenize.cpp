// MUTANT: correct but quadratic: copies the text and erases from the front for every token.
#include <cctype>

#include "text.hpp"

namespace {
// <cctype> functions take an int that must be an unsigned char value (or EOF): cast a plain char first.
bool is_space(char c) { return std::isspace(static_cast<unsigned char>(c)) != 0; }
}  // namespace

std::vector<std::string> tokenize(std::string_view text) {
    std::vector<std::string> tokens;
    std::string rest(text);
    while (true) {
        std::size_t a = 0;
        while (a < rest.size() && is_space(rest[a])) ++a;
        rest.erase(0, a);
        if (rest.empty()) break;
        std::size_t b = 0;
        while (b < rest.size() && !is_space(rest[b])) ++b;
        tokens.push_back(rest.substr(0, b));
        rest.erase(0, b);
    }
    return tokens;
}
