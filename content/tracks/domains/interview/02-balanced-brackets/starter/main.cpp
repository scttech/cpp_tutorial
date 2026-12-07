// Balanced brackets on a few examples. Read-only. Press Run.
#include <iostream>
#include <string_view>

#include "brackets.hpp"

int main() {
    for (std::string_view s : {"([]{})", "([)]", "f(a[i], {1, 2})", "((x)", "}"}) {
        const auto error = interview::first_error(s);
        std::cout << s << ": " << (interview::balanced(s) ? "balanced" : "not balanced");
        if (error) std::cout << ", first error at position " << *error;
        std::cout << ", depth " << interview::max_depth(s) << "\n";
    }
}
