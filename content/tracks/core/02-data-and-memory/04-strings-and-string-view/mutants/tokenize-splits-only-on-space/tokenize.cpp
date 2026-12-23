// MUTANT: treats only ' ' as whitespace: tabs and newlines stay inside tokens.
#include <cctype>

#include "text.hpp"

namespace {
// <cctype> functions take an int that must be an unsigned char value (or EOF): cast a plain char first.
bool is_space(char c) { return c == ' '; }
}  // namespace

std::vector<std::string> tokenize(std::string_view text) {
    std::vector<std::string> tokens;
    std::size_t i = 0;
    while (i < text.size()) {
        while (i < text.size() && is_space(text[i])) ++i;  // skip whitespace
        const std::size_t start = i;
        while (i < text.size() && !is_space(text[i])) ++i;  // the word
        if (i > start) tokens.emplace_back(text.substr(start, i - start));
    }
    return tokens;
}
