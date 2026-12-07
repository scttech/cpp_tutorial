// Grids as graphs. A grid is a rectangular vector of strings; '#' is a wall (or land, for islands).
// Moves are up, down, left and right.
#pragma once
#include <cstddef>
#include <queue>
#include <string>
#include <utility>
#include <vector>

namespace interview {

using Grid = std::vector<std::string>;

// The fewest steps from the 'S' cell to the 'E' cell through non-wall cells, or -1 if E cannot be reached
// (or there is no S or no E). Fast tier: O(rows * cols).
inline int shortest_path(const Grid& g) {
    // TODO
    (void)g;
    return 0;
}

// How many groups of '#' cells are connected up/down/left/right.
// Fast tier: a 2000 x 2000 map holding one winding island (no recursion).
inline int count_islands(const Grid& g) {
    // TODO
    (void)g;
    return 0;
}

// For every cell, the fewest steps to the nearest cell holding `target`, moving through non-wall cells;
// -1 for walls and for cells that cannot reach any target. Fast tier: O(rows * cols) however many targets.
inline std::vector<std::vector<int>> nearest_distance(const Grid& g, char target) {
    // TODO
    (void)target;
    return std::vector<std::vector<int>>(g.size(), std::vector<int>(g.empty() ? 0 : g[0].size(), -1));
}

}  // namespace interview
