#pragma once
// Declarations of the functions you write in this lesson. main.cpp includes this file, and each function
// is defined in its own .cpp file.
#include <string>
#include <vector>

double mean(const std::vector<double>& values);
double median(const std::vector<double>& values);
int mode(const std::vector<int>& values);
std::string kind_of(int value);
std::string kind_of(double value);
