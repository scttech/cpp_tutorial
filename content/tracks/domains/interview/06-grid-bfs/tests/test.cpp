#include <cstddef>
#include <string>
#include <vector>

#include "grid.hpp"
#include "zth_test.hpp"

using interview::Grid;
using Rows = std::vector<std::vector<int>>;

// ---- Works ---------------------------------------------------------------------------------------
ZTH_TEST("works", "shortest_path through a small maze") {
    const Grid maze = {
        "S.#.....",
        ".##.###.",
        "....#...",
        "#.#...#E",
    };
    ZTH_EXPECT_EQ(interview::shortest_path(maze), 12);
}
ZTH_TEST("works", "shortest_path in an open room is the Manhattan distance") {
    ZTH_EXPECT_EQ(interview::shortest_path({"S...", "....", "...E"}), 5);
}
ZTH_TEST("works", "count_islands counts groups of # connected sideways") {
    ZTH_EXPECT_EQ(interview::count_islands({"##..#", "#...#", "..#..", "##..#"}), 5);
}
ZTH_TEST("works", "nearest_distance to the nearest of two targets") {
    const Rows want = {{0, 1, 2, 2, -1}, {1, -1, -1, 1, 0}, {2, 3, 3, 2, -1}};
    ZTH_EXPECT_TRUE(interview::nearest_distance({"H...#", ".##.H", "....#"}, 'H') == want);
}

// ---- Robust --------------------------------------------------------------------------------------
ZTH_TEST("robust", "empty grids") {
    ZTH_EXPECT_EQ(interview::shortest_path({}), -1);
    ZTH_EXPECT_EQ(interview::count_islands({}), 0);
    ZTH_EXPECT_TRUE(interview::nearest_distance({}, 'H').empty());
}
ZTH_TEST("robust", "no S, no E, or E walled off: -1") {
    ZTH_EXPECT_EQ(interview::shortest_path({"....", "...E"}), -1);
    ZTH_EXPECT_EQ(interview::shortest_path({"S...", "...."}), -1);
    ZTH_EXPECT_EQ(interview::shortest_path({"S.#.", "..#E"}), -1);
}
ZTH_TEST("robust", "S next to E is one step; one row and one column") {
    ZTH_EXPECT_EQ(interview::shortest_path({"SE"}), 1);
    ZTH_EXPECT_EQ(interview::shortest_path({"S...#..E"}), -1);
    ZTH_EXPECT_EQ(interview::shortest_path({"S", ".", ".", "E"}), 3);
}
ZTH_TEST("robust", "no diagonal moves") {
    ZTH_EXPECT_EQ(interview::shortest_path({"S#", "#E"}), -1);
    ZTH_EXPECT_EQ(interview::count_islands({"#.", ".#"}), 2);
}
ZTH_TEST("robust", "islands on the edges, and a map with no land or all land") {
    ZTH_EXPECT_EQ(interview::count_islands({"#...#", ".....", "#...#"}), 4);
    ZTH_EXPECT_EQ(interview::count_islands({"...", "..."}), 0);
    ZTH_EXPECT_EQ(interview::count_islands({"###", "###"}), 1);
    ZTH_EXPECT_EQ(interview::count_islands({"#.#.#.#"}), 4);
}
ZTH_TEST("robust", "a ring-shaped island with water inside is one island") {
    ZTH_EXPECT_EQ(interview::count_islands({"#####", "#...#", "#.#.#", "#...#", "#####"}), 2);
}
ZTH_TEST("robust", "nearest_distance: no target, and a region no target can reach") {
    ZTH_EXPECT_TRUE(interview::nearest_distance({"..", ".."}, 'H') == (Rows{{-1, -1}, {-1, -1}}));
    ZTH_EXPECT_TRUE(interview::nearest_distance({"H.#.."}, 'H') == (Rows{{0, 1, -1, -1, -1}}));
}
ZTH_TEST("robust", "the shortest path is found even when a longer one is explored first") {
    const Grid g = {
        "S......",
        ".#####.",
        ".#...#.",
        ".#.#.#.",
        "...#..E",
    };
    ZTH_EXPECT_EQ(interview::shortest_path(g), 10);
}

// ---- Fast ----------------------------------------------------------------------------------------
// A 1500 x 1500 serpentine: walls on every other row, with a gap alternating between the two ends.
static Grid serpentine(int n) {
    Grid g(static_cast<std::size_t>(n), std::string(static_cast<std::size_t>(n), '.'));
    for (int r = 1; r < n; r += 2) {
        g[r] = std::string(static_cast<std::size_t>(n), '#');
        g[r][(r / 2) % 2 == 0 ? n - 1 : 0] = '.';
    }
    return g;
}
ZTH_TEST("fast", "a 1500 x 1500 open room: BFS visits each cell once") {
    Grid g(1500, std::string(1500, '.'));
    g[0][0] = 'S';
    g[1499][1499] = 'E';
    ZTH_EXPECT_EQ(interview::shortest_path(g), 2998);
}
ZTH_TEST("fast", "a 1500 x 1500 serpentine maze: over a million steps") {
    Grid g = serpentine(1500);
    g[0][0] = 'S';
    g[1498][0] = 'E';
    const int d = interview::shortest_path(g);
    ZTH_EXPECT_TRUE(d > 1'000'000);
}
ZTH_TEST("fast", "a 2000 x 2000 map with one island winding through it (no recursion)") {
    Grid g = serpentine(2000);
    for (std::string& row : g)
        for (char& ch : row) ch = ch == '#' ? '.' : '#';  // the open serpentine becomes one long island
    ZTH_EXPECT_EQ(interview::count_islands(g), 1);
}
ZTH_TEST("fast", "distances from 1,000 targets on a 1000 x 1000 grid (one BFS from all of them)") {
    Grid g(1000, std::string(1000, '.'));
    for (int i = 0; i < 1000; ++i) g[static_cast<std::size_t>((i * 37) % 1000)][static_cast<std::size_t>((i * 91) % 1000)] = 'H';
    const auto d = interview::nearest_distance(g, 'H');
    ZTH_EXPECT_EQ(d[0][0], 0);  // i = 0 puts a target at (0, 0)
    int far = 0;
    for (const auto& row : d)
        for (int x : row) far = x > far ? x : far;
    ZTH_EXPECT_TRUE(far > 0 && far < 200);
}
