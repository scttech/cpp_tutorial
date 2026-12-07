# Grids: BFS, flood fill and multi-source distances

> **The interviewer says:** "Here is a maze as a grid of characters. How many steps is the shortest way from S to E?"

A grid is a graph in disguise: each cell is a node, and its up, down, left and right neighbours are its edges. Say that sentence in the interview, and three classic questions become textbook graph algorithms.

## Talk it through

**Shortest path: BFS.** Every move costs one step, so breadth-first search finds the shortest path: it visits all cells at distance 1, then all at distance 2, and so on, so the first time it reaches E is by a shortest route. Use a `std::queue` of cells and a `dist` array (or a visited flag). **Mark a cell visited when you enqueue it**, not when you dequeue it, or the same cell is queued many times. O(rows × cols). Depth-first search does find *a* path, but not the shortest, and trying every path is exponential.

**Counting islands: flood fill.** Scan every cell; each land cell not yet visited starts a new island, and a flood fill (BFS or DFS) marks the whole island visited. The total work is still O(rows × cols): each cell is filled once. The recursive DFS is the shortest to write, but its depth can be the island's size: on a 2000 × 2000 map a single winding island means millions of nested calls. Use a queue or an explicit stack.

**Distance to the nearest target: multi-source BFS.** Running one BFS per target costs O(targets × cells). Instead, put **every target in the queue at the start**, all at distance 0, and run one BFS: each cell is reached first from its nearest target. O(rows × cols) no matter how many targets.

## Your task

Grids are rectangular `std::vector<std::string>`; `'#'` is a wall (or land, for islands); moves are up, down, left, right (no diagonals). In `grid.hpp`:

| Function | Returns |
|---|---|
| `shortest_path(grid)` | the fewest steps from the `'S'` cell to the `'E'` cell through non-wall cells, or -1 if E cannot be reached (or there is no S or no E) |
| `count_islands(map)` | how many groups of `'#'` cells are connected up/down/left/right |
| `nearest_distance(grid, target)` | for every cell, the fewest steps to the nearest cell holding `target`, moving through non-wall cells; -1 for walls and for cells that cannot reach any target |

## The tiers

- **Works**: small mazes, a few islands, distances to two targets.
- **Robust**: empty grids, unreachable goals, one row or one column, no diagonal moves, S next to E.
- **Fast**: 1500 × 1500 mazes, a 2000 × 2000 map with one island winding through four million cells, and distances to a thousand targets at once.
