#include <iostream>
#include <string>
#include <vector>

#include "repeat.hpp"
#include "stats.hpp"

int main() {
    std::cout << "repeat(\"ab\") = " << repeat("ab") << "\n";
    std::cout << "repeat(\"ab\", 3) = " << repeat("ab", 3) << "\n";
    std::cout << "repeat(\"ab\", 3, \"-\") = " << repeat("ab", 3, "-") << "\n";

    const std::vector<double> data{3.0, 1.0, 2.0, 10.0};
    std::cout << "mean = " << mean(data) << ", median = " << median(data) << "\n";
    std::cout << "mode = " << mode({4, 1, 4, 2, 2, 4}) << "\n";
    std::cout << "kind_of(3) = " << kind_of(3) << ", kind_of(3.5) = " << kind_of(3.5) << "\n";
}
