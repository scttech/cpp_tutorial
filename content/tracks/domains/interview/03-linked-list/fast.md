# Fast path: linked lists

- **Reverse in place**: `prev = nullptr`; loop: `next = cur->next; cur->next = prev; prev = cur; cur = next;`; return `prev`. Save `next` before you relink, or the rest of the list is lost.
- Recursion uses a stack frame per node: fine for 10 nodes, a crash for a million. Iterate.
- **Fast and slow pointers**: `slow` steps 1, `fast` steps 2. Middle of the list when `fast` ends; check `fast && fast->next` before every double step.
- **Floyd cycle detection**: they meet if and only if there is a cycle. O(1) memory, unlike a `std::unordered_set<const Node*>` of visited nodes.
- **Cycle start**: after the meeting, reset one pointer to the head; step both by one; they meet at the cycle's first node.
- In real C++, prefer `std::vector` (contiguous, cache-friendly); `std::forward_list` exists, and has `reverse()` built in.
