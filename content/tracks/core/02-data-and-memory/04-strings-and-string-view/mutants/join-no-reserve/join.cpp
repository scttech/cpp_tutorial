// MUTANT: correct, but grows the string repeatedly (fails the Fast tier).
#include "text.hpp"

std::string join(const std::vector<std::string>& parts, std::string_view sep) {
    std::size_t total = 0;
    for (const auto& p : parts) total += p.size();
    if (!parts.empty()) total += sep.size() * (parts.size() - 1);

    std::string out;
    (void)total;
    for (std::size_t i = 0; i < parts.size(); ++i) {
        if (i > 0) out += sep;
        out += parts[i];
    }
    return out;
}
