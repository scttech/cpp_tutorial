#include "beacon/config.hpp"

#include <cstdlib>

namespace beacon {

namespace {

std::string trim(const std::string& s) {
    std::size_t a = 0, b = s.size();
    while (a < b && (s[a] == ' ' || s[a] == '\t' || s[a] == '\r')) ++a;
    while (b > a && (s[b - 1] == ' ' || s[b - 1] == '\t' || s[b - 1] == '\r')) --b;
    return s.substr(a, b - a);
}

bool to_int(const std::string& s, int lo, int hi, int& out) {
    if (s.empty()) return false;
    char* end = nullptr;
    const long v = std::strtol(s.c_str(), &end, 10);
    if (*end != '\0' || v < lo || v > hi) return false;
    out = static_cast<int>(v);
    return true;
}

}  // namespace

ParsedConfig parse_config(const std::string& text) {
    ParsedConfig result;
    std::size_t pos = 0;
    int line_no = 0;
    while (pos <= text.size()) {
        std::size_t eol = text.find('\n', pos);
        if (eol == std::string::npos) eol = text.size();
        const std::string line = trim(text.substr(pos, eol - pos));
        pos = eol + 1;
        ++line_no;
        if (line.empty() || line[0] == '#') continue;
        const std::size_t eq = line.find('=');
        if (eq == std::string::npos) {
            result.problems.push_back("line " + std::to_string(line_no) + ": expected key=value");
            continue;
        }
        const std::string key = trim(line.substr(0, eq));
        const std::string value = trim(line.substr(eq + 1));
        if (key == "name") {
            // BCN-88: the new devices are named after their room, which does not fit in 31 characters.
            if (value.empty() || value.size() > kMaxNameLength)
                result.problems.push_back("line " + std::to_string(line_no) + ": name must be 1 to 64 characters");
            else
                result.config.name = value;
        } else if (key == "server") {
            if (value.empty())
                result.problems.push_back("line " + std::to_string(line_no) + ": server is empty");
            else
                result.config.server = value;
        } else if (key == "interval_s") {
            if (!to_int(value, 1, 3600, result.config.interval_s))
                result.problems.push_back("line " + std::to_string(line_no) + ": interval_s must be 1 to 3600");
        } else if (key == "batch_size") {
            if (!to_int(value, 1, 64, result.config.batch_size))
                result.problems.push_back("line " + std::to_string(line_no) + ": batch_size must be 1 to 64");
        } else {
            result.problems.push_back("line " + std::to_string(line_no) + ": unknown key " + key);
        }
    }
    return result;
}

}  // namespace beacon
