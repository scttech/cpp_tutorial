// MUTANT: islands are filled with recursion as deep as the island is big
// Grids as graphs: BFS shortest path, flood-fill island counting, multi-source BFS distances.
#pragma once
#include <cstddef>
#include <queue>
#include <string>
#include <utility>
#include <vector>

namespace interview {

using Grid = std::vector<std::string>;

namespace detail {
constexpr int dr[4] = {-1, 1, 0, 0};
constexpr int dc[4] = {0, 0, -1, 1};

// BFS from every cell in `sources` (distance 0) through non-wall cells. Returns a flat rows * cols grid of distances, -1 where unreached.
inline std::vector<int> bfs(const Grid& g, const std::vector<std::pair<int, int>>& sources) {
    const int rows = static_cast<int>(g.size());
    const int cols = rows ? static_cast<int>(g[0].size()) : 0;
    std::vector<int> dist(static_cast<std::size_t>(rows) * static_cast<std::size_t>(cols), -1);
    std::queue<std::pair<int, int>> q;
    for (const auto& [r, c] : sources) {
        dist[static_cast<std::size_t>(r * cols + c)] = 0;
        q.push({r, c});
    }
    while (!q.empty()) {
        const auto [r, c] = q.front();
        q.pop();
        const int here = dist[static_cast<std::size_t>(r * cols + c)];
        for (int d = 0; d < 4; ++d) {
            const int nr = r + dr[d];
            const int nc = c + dc[d];
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || g[nr][nc] == '#') continue;
            int& nd = dist[static_cast<std::size_t>(nr * cols + nc)];
            if (nd != -1) continue;
            nd = here + 1;  // marked when queued, so each cell is queued once
            q.push({nr, nc});
        }
    }
    return dist;
}

inline std::vector<std::pair<int, int>> cells_holding(const Grid& g, char ch) {
    std::vector<std::pair<int, int>> out;
    for (int r = 0; r < static_cast<int>(g.size()); ++r)
        for (int c = 0; c < static_cast<int>(g[r].size()); ++c)
            if (g[r][c] == ch) out.push_back({r, c});
    return out;
}
}  // namespace detail

// The fewest steps from 'S' to 'E' through non-wall cells, or -1. O(rows * cols).
inline int shortest_path(const Grid& g) {
    const auto starts = detail::cells_holding(g, 'S');
    const auto ends = detail::cells_holding(g, 'E');
    if (starts.empty() || ends.empty()) return -1;
    const int cols = static_cast<int>(g[0].size());
    const std::vector<int> dist = detail::bfs(g, {starts.front()});
    const auto [er, ec] = ends.front();
    return dist[static_cast<std::size_t>(er * cols + ec)];
}

inline void fill(const Grid& g, std::vector<char>& seen, int r, int c, int rows, int cols) {
    if (r < 0 || r >= rows || c < 0 || c >= cols || g[r][c] != '#' || seen[static_cast<std::size_t>(r * cols + c)]) return;
    seen[static_cast<std::size_t>(r * cols + c)] = 1;
    fill(g, seen, r - 1, c, rows, cols);
    fill(g, seen, r + 1, c, rows, cols);
    fill(g, seen, r, c - 1, rows, cols);
    fill(g, seen, r, c + 1, rows, cols);
}

inline int count_islands(const Grid& g) {
    const int rows = static_cast<int>(g.size());
    const int cols = rows ? static_cast<int>(g[0].size()) : 0;
    std::vector<char> seen(static_cast<std::size_t>(rows) * static_cast<std::size_t>(cols), 0);
    int islands = 0;
    std::queue<std::pair<int, int>> q;
    for (int r0 = 0; r0 < rows; ++r0) {
        for (int c0 = 0; c0 < cols; ++c0) {
            if (g[r0][c0] != '#' || seen[static_cast<std::size_t>(r0 * cols + c0)]) continue;
            ++islands;
            fill(g, seen, r0, c0, rows, cols);
            while (!q.empty()) {
                const auto [r, c] = q.front();
                q.pop();
                for (int d = 0; d < 4; ++d) {
                    const int nr = r + detail::dr[d];
                    const int nc = c + detail::dc[d];
                    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || g[nr][nc] != '#') continue;
                    char& s = seen[static_cast<std::size_t>(nr * cols + nc)];
                    if (s) continue;
                    s = 1;
                    q.push({nr, nc});
                }
            }
        }
    }
    return islands;
}

// For every cell, the fewest steps to the nearest cell holding `target` (-1 for walls and unreachable cells). One multi-source BFS.
inline std::vector<std::vector<int>> nearest_distance(const Grid& g, char target) {
    const int rows = static_cast<int>(g.size());
    const int cols = rows ? static_cast<int>(g[0].size()) : 0;
    const std::vector<int> dist = detail::bfs(g, detail::cells_holding(g, target));
    std::vector<std::vector<int>> out(static_cast<std::size_t>(rows), std::vector<int>(static_cast<std::size_t>(cols)));
    for (int r = 0; r < rows; ++r)
        for (int c = 0; c < cols; ++c) out[static_cast<std::size_t>(r)][static_cast<std::size_t>(c)] = dist[static_cast<std::size_t>(r * cols + c)];
    return out;
}

}  // namespace interview
