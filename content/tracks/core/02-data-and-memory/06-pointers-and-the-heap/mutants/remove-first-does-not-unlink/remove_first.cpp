// MUTANT: deletes the node while the list still points at it (use after free).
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
    (void)rest;
    delete cur;                                                 // ...then delete
    return head;
}
