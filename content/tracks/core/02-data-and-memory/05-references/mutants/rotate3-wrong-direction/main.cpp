#include <iostream>
#include <vector>

#include "refs.hpp"

int main() {
    int x = 1, y = 2, z = 3;
    rotate3(x, y, z);
    std::cout << x << " " << y << " " << z << "\n";  // 2 3 1

    std::vector<int> v{4, 9, 2, 9};
    largest_in(v) = 0;  // sets the FIRST 9 to 0
    for (int n : v) std::cout << n << " ";
    std::cout << "\n";
}
