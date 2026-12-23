// MUTANT: stops before the final node, which leaks.
#include <cstddef>

#include "list.hpp"

void free_list(Node* head) {
    while (head != nullptr && head->next != nullptr) {
        Node* following = head->next;
        delete head;
        head = following;
    }
}
