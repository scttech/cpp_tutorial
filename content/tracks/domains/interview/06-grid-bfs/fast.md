# Fast path: grids

- A grid is a graph: cell = node, the 4 neighbours = edges. Directions as two small arrays: `dr = {-1, 1, 0, 0}`, `dc = {0, 0, -1, 1}`.
- **BFS** (`std::queue<std::pair<int, int>>` + a `dist` grid initialised to -1) gives shortest paths when every step costs 1. Mark (set `dist`) when you **enqueue**.
- **Flood fill** for connected components: BFS or an explicit `std::vector` stack. Recursive DFS overflows the stack on big grids.
- **Multi-source BFS**: enqueue all sources at distance 0, then one ordinary BFS. O(cells), however many sources.
- Check `0 <= r < rows` and `0 <= c < cols` before indexing; an empty grid has no `grid[0]`.
- Store a 2D grid as a flat `std::vector<int>` of `rows * cols`, indexed `r * cols + c`: one allocation, cache-friendly.
