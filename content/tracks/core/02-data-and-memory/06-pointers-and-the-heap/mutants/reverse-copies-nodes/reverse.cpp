// MUTANT: builds a new reversed list from new nodes and leaks the original (allocates; fails Fast and Clean).
#include <cstddef>

#include "list.hpp"

Node* list_reverse(Node* head) {
    Node* out = nullptr;
    for (const Node* p = head; p != nullptr; p = p->next) out = new Node{p->value, out};
    return out;
}
