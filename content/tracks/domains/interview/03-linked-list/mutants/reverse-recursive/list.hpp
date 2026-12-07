// MUTANT: recursive reversal: one stack frame per node
// Linked lists: reversal, the middle node, and cycles. The tests own the nodes: only relink next pointers.
#pragma once
#include "node.hpp"

namespace interview {

// Reverse the list in place; return the new head. O(n) time, O(1) memory.
inline Node* reverse(Node* head) {
    if (head == nullptr || head->next == nullptr) return head;
    Node* rest = reverse(head->next);
    head->next->next = head;
    head->next = nullptr;
    return rest;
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

inline bool has_cycle(const Node* head) { return meeting_point(head) != nullptr; }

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
