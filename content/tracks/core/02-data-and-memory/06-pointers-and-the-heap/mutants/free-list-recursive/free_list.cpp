// MUTANT: recursion depth grows with the list: half a million nodes overflow the stack.
#include <cstddef>

#include "list.hpp"

void free_list(Node* head) {
    if (head == nullptr) return;
    free_list(head->next);
    delete head;
}
