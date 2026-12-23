// MUTANT: treats digits as part of words.
#include "text.hpp"

namespace {
bool is_letter(char c) { return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9'); }
char lower(char c) { return (c >= 'A' && c <= 'Z') ? static_cast<char>(c - 'A' + 'a') : c; }
}  // namespace

std::map<std::string, int> word_frequencies(std::string_view text) {
    std::map<std::string, int> counts;
    std::string word;
    for (char c : text) {
        if (is_letter(c)) {
            word += lower(c);
        } else if (!word.empty()) {
            ++counts[word];
            word.clear();
        }
    }
    if (!word.empty()) ++counts[word];  // the text may end in the middle of a word
    return counts;
}
