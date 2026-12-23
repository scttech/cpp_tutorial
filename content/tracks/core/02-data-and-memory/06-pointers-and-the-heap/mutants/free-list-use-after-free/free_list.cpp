// MUTANT: reads head->next after deleting head.
#include <cstddef>

#include "list.hpp"

void free_list(Node* head) {
    while (head != nullptr) {
        delete head;
        head = head->next;
    }
}
