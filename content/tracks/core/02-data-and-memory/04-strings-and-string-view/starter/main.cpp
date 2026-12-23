#include <iostream>
#include <string>
#include <string_view>

#include "text.hpp"

int main() {
    const std::string text = "  The cat and the hat.  THE END!  ";
    for (const auto& w : tokenize(text)) std::cout << "[" << w << "]";
    std::cout << "\n";
    for (const auto& [word, n] : word_frequencies(text)) std::cout << word << "=" << n << " ";
    std::cout << "\n";
    std::cout << "trim: [" << trim(text) << "]\n";
    std::cout << "first_word: [" << first_word(text) << "]\n";
    std::cout << "join: " << join(tokenize(text), "+") << "\n";

    const std::string_view cafe = "caf\xc3\xa9";  // 5 bytes, 4 characters
    std::cout << cafe << " has " << cafe.size() << " bytes and " << utf8_length(cafe) << " characters\n";
}
