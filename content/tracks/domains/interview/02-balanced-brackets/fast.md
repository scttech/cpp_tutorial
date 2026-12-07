# Fast path: balanced brackets

- The bracket that must close next is the **most recently opened** one: last in, first out, so use a stack (`std::vector<char>` with `push_back` / `back` / `pop_back`, or of positions if you need to report errors).
- Opener: push. Closer: the stack must be non-empty **and** its top must be the matching opener; pop. End: the stack must be empty.
- Counting per kind is wrong (`([)]`); deleting pairs repeatedly is O(n²); recursion overflows the stack on deep input. One loop with an explicit stack is O(n).
- For error positions, push the **position** of each opener; at the end, the earliest unclosed opener is at the **bottom** of the stack (`front()`).
- Use `std::string_view` for read-only string parameters: no copy.
