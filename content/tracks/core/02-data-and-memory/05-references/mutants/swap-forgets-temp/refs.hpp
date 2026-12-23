#pragma once
// Declarations of the functions you write in this lesson. main.cpp includes this file, and each function
// is defined in a .cpp file of its own step.
#include <cstddef>
#include <vector>

void swap_values(int& a, int& b);
void rotate3(int& a, int& b, int& c);
const int& larger(const int& a, const int& b);
int& largest_in(std::vector<int>& v);
int& element_or(std::vector<int>& v, std::size_t i, int& fallback);
void clamp_all(std::vector<int>& v, int lo, int hi);
