#pragma once

#include <cstddef>
#include <string>
#include <vector>

namespace beacon {

struct Config {
    std::string name = "unnamed";  // the device name the server shows
    std::string server = "localhost:9000";
    int interval_s = 10;  // seconds between samples (1..3600)
    int batch_size = 8;   // readings per packet (1..64)
};

struct ParsedConfig {
    Config config;                      // every setting that was valid; the others keep their defaults
    std::vector<std::string> problems;  // one message per line that was ignored
};

// The longest device name the config file may contain.
constexpr std::size_t kMaxNameLength = 64;

// Parses "key=value" lines. Blank lines and lines that start with '#' are ignored. Unknown keys and bad values are reported
// in `problems` and ignored.
ParsedConfig parse_config(const std::string& text);

}  // namespace beacon
