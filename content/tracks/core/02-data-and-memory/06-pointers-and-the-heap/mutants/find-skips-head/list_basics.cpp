// MUTANT: starts at the second node (and crashes on an empty list).
#include <cstddef>

#include "list.hpp"

Node* push_front(Node* head, int value) {
    return new Node{value, head};  // the new node points at the old head, and becomes the head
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
    for (Node* p = head->next; p != nullptr; p = p->next) {
        if (p->value == value) return p;
    }
    return nullptr;
}
