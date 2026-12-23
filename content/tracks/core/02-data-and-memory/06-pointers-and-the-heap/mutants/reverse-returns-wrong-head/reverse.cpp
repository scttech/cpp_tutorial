// MUTANT: returns the (now null) loop variable instead of the new head.
#include <cstddef>

#include "list.hpp"

Node* list_reverse(Node* head) {
    Node* prev = nullptr;
    while (head != nullptr) {
        Node* following = head->next;  // remember the rest before overwriting the link
        head->next = prev;
        prev = head;
        head = following;
    }
    return head;
}
