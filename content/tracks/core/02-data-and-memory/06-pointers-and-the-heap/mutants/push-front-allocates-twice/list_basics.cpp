// MUTANT: allocates a temporary node and leaks it (fails Fast and Clean).
#include <cstddef>

#include "list.hpp"

Node* push_front(Node* head, int value) {
    Node* scratch = new Node{value, head};
    return new Node{scratch->value, scratch->next};
}

Node* push_back(Node* head, int value) {
    Node* node = new Node{value, nullptr};
    if (head == nullptr) return node;  // empty list: the new node is the whole list
    Node* last = head;
    while (last->next != nullptr) last = last->next;  // walk to the final node
    last->next = node;
    return head;
}

std::size_t list_length(const Node* head) {
    std::size_t n = 0;
    for (const Node* p = head; p != nullptr; p = p->next) ++n;
    return n;
}

Node* list_find(Node* head, int value) {
    for (Node* p = head; p != nullptr; p = p->next) {
        if (p->value == value) return p;
    }
    return nullptr;
}
