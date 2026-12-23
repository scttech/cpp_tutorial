#pragma once
#include <string>

// Default arguments belong on the declaration, here in the header. Callers fill them in from what they see.
std::string repeat(const std::string& s, int times = 2, const std::string& sep = "");
