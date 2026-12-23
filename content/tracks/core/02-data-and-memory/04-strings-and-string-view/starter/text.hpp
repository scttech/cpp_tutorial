#pragma once
// Declarations of the functions you write in this lesson. main.cpp includes this file, and each function
// is defined in its own .cpp file.
#include <cstddef>
#include <map>
#include <string>
#include <string_view>
#include <vector>

std::vector<std::string> tokenize(std::string_view text);
std::map<std::string, int> word_frequencies(std::string_view text);
std::string_view trim(std::string_view s);
std::string_view first_word(std::string_view s);
std::string join(const std::vector<std::string>& parts, std::string_view sep);
std::size_t utf8_length(std::string_view s);
