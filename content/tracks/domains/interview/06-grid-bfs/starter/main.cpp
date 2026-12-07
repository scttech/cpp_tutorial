// Grids on a few examples. Read-only. Press Run.
#include <iomanip>
#include <iostream>

#include "grid.hpp"

int main() {
    const interview::Grid maze = {
        "S.#.....",
        ".##.###.",
        "....#...",
        "#.#...#E",
    };
    std::cout << "shortest path: " << interview::shortest_path(maze) << " steps\n";

    const interview::Grid map = {
        "##..#",
        "#...#",
        "..#..",
        "##..#",
    };
    std::cout << "islands: " << interview::count_islands(map) << "\n";

    const interview::Grid town = {
        "H...#",
        ".##.H",
        "....#",
    };
    std::cout << "distance to the nearest hospital:\n";
    for (const auto& row : interview::nearest_distance(town, 'H')) {
        for (int d : row) std::cout << std::setw(3) << d;
        std::cout << "\n";
    }
}
