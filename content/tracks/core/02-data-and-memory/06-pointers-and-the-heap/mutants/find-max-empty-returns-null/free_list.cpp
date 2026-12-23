#include <cstddef>

#include "list.hpp"

void free_list(Node* head) {
    while (head != nullptr) {
        Node* following = head->next;  // read the link BEFORE deleting the node that holds it
        delete head;
        head = following;
    }
}
