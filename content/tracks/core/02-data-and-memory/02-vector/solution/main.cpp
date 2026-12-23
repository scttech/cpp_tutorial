#include <cstddef>
#include <iostream>
#include <vector>

#include "rle.hpp"

int main() {
    // How does a vector grow? Watch the capacity jump while the size goes up by one.
    std::vector<int> v;
    std::size_t last_capacity = v.capacity();
    for (int i = 0; i < 20; ++i) {
        v.push_back(i);
        if (v.capacity() != last_capacity) {
            last_capacity = v.capacity();
            std::cout << "size " << v.size() << ": capacity grew to " << last_capacity << "\n";
        }
    }

    for (const Run& r : encode({5, 5, 5, 2, 2, 9})) std::cout << r << "\n";
}
