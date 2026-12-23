#include "text.hpp"

// How often does each word occur? A word is a run of ASCII letters (a-z, A-Z); EVERY other byte
// (digits, punctuation, the bytes of non-ASCII characters) separates words. Words are lowercased.
std::map<std::string, int> word_frequencies(std::string_view text) {
    // TODO
    (void)text;
    return {};
}
