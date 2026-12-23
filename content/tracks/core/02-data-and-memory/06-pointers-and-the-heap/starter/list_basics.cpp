#include <cstddef>

#include "list.hpp"

// Add a new node holding `value` at the front. Returns the new head.
Node* push_front(Node* head, int value) {
    // TODO: allocate a node with `new`
    (void)value;
    return head;
}

// Add a new node at the END. Returns the head (a new node if the list was empty).
Node* push_back(Node* head, int value) {
    // TODO
    (void)value;
    return head;
}

// How many nodes? (An empty list has 0.)
std::size_t list_length(const Node* head) {
    // TODO
    (void)head;
    return 0;
}

// The first node holding `value`, or nullptr. (Return the node itself, not a copy.)
Node* list_find(Node* head, int value) {
    // TODO
    (void)head;
    (void)value;
    return nullptr;
}
