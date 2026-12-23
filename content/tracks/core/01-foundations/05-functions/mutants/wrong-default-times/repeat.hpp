// MUTANT: default argument times = 1 instead of 2: repeat("ab") is "ab".
#pragma once
#include <string>

// Default arguments belong on the declaration, here in the header. Callers fill them in from what they see.
std::string repeat(const std::string& s, int times = 1, const std::string& sep = "");
