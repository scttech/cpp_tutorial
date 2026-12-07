// MUTANT: a set of visited nodes: O(n) memory
// Linked lists: reversal, the middle node, and cycles. The tests own the nodes: only relink next pointers.
#pragma once
#include "node.hpp"
#include <unordered_set>

namespace interview {

// Reverse the list in place; return the new head. O(n) time, O(1) memory.
inline Node* reverse(Node* head) {
    Node* prev = nullptr;
    Node* cur = head;
    while (cur != nullptr) {
        Node* next = cur->next;  // save the rest before relinking
        cur->next = prev;
        prev = cur;
        cur = next;
    }
    return prev;
}

// The middle node (the second of two for an even length). Slow moves 1, fast moves 2.
inline const Node* middle(const Node* head) {
    const Node* slow = head;
    const Node* fast = head;
    while (fast != nullptr && fast->next != nullptr) {
        slow = slow->next;
        fast = fast->next->next;
    }
    return slow;
}

// The node where the slow and fast pointers meet, or nullptr if fast reaches the end (no cycle). Floyd's algorithm.
inline const Node* meeting_point(const Node* head) {
    const Node* slow = head;
    const Node* fast = head;
    while (fast != nullptr && fast->next != nullptr) {
        slow = slow->next;
        fast = fast->next->next;
        if (slow == fast) return slow;
    }
    return nullptr;
}

inline bool has_cycle(const Node* head) {
    std::unordered_set<const Node*> seen;
    for (const Node* n = head; n != nullptr; n = n->next)
        if (!seen.insert(n).second) return true;
    return false;
}

// From the meeting point and from the head, one step at a time: the two pointers meet at the cycle's first node.
inline const Node* cycle_start(const Node* head) {
    const Node* meet = meeting_point(head);
    if (meet == nullptr) return nullptr;
    const Node* a = head;
    while (a != meet) {
        a = a->next;
        meet = meet->next;
    }
    return a;
}

}  // namespace interview
