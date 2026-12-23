// MUTANT: copies into a local string and returns a view of it, which is destroyed on return.
#include <cctype>

#include "text.hpp"

namespace {
// <cctype> functions take an int that must be an unsigned char value (or EOF): cast a plain char first.
bool is_space(char c) { return std::isspace(static_cast<unsigned char>(c)) != 0; }
}  // namespace

std::string_view trim(std::string_view s) {
    std::size_t begin = 0;
    while (begin < s.size() && is_space(s[begin])) ++begin;
    std::size_t end = s.size();
    while (end > begin && is_space(s[end - 1])) --end;
    std::string copy(s.substr(begin, end - begin));
    return copy;
}

std::string_view first_word(std::string_view s) {
    std::size_t begin = 0;
    while (begin < s.size() && is_space(s[begin])) ++begin;
    std::size_t end = begin;
    while (end < s.size() && !is_space(s[end])) ++end;
    return s.substr(begin, end - begin);
}
