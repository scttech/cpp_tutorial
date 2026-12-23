// MUTANT: recurses after deleting, so it removes every matching node, not just the first.
#include <cstddef>

#include "list.hpp"

Node* remove_first(Node* head, int value) {
    Node* prev = nullptr;
    Node* cur = head;
    while (cur != nullptr && cur->value != value) {
        prev = cur;
        cur = cur->next;
    }
    if (cur == nullptr) return head;  // not found: nothing to do

    Node* rest = cur->next;
    if (prev != nullptr) prev->next = rest; else head = rest;  // unlink first...
    delete cur;
    return remove_first(head, value);
}
