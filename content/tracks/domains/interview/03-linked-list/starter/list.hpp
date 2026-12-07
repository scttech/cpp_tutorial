// Linked lists: reversal, the middle node, and cycles. The tests own the nodes: only relink next pointers.
#pragma once
#include "node.hpp"

namespace interview {

// Reverse the list in place; return the new head (nullptr for an empty list). Fast tier: a loop, not recursion.
inline Node* reverse(Node* head) {
    // TODO
    return head;
}

// The middle node; for an even length the second of the two middle nodes; nullptr for an empty list. No cycle.
inline const Node* middle(const Node* head) {
    // TODO
    return head;
}

// Whether following next from head ever revisits a node. Fast tier: O(1) memory (no allocation at all).
inline bool has_cycle(const Node* head) {
    // TODO
    (void)head;
    return false;
}

// The first node of the cycle, or nullptr if there is none. Fast tier: O(1) memory.
inline const Node* cycle_start(const Node* head) {
    // TODO
    (void)head;
    return nullptr;
}

}  // namespace interview
