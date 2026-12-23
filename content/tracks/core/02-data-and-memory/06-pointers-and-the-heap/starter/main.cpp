#include <iostream>

#include "list.hpp"

int main() {
    int on_stack = 1;                // lives in this function's stack frame, vanishes when main returns
    int* on_heap = new int(2);       // lives until you delete it
    std::cout << "stack value " << on_stack << " at " << &on_stack << "\n";
    std::cout << "heap value  " << *on_heap << " at " << on_heap << "\n";
    delete on_heap;                  // every new needs exactly one delete
    on_heap = nullptr;               // and the old pointer must not be used again

    Node* list = nullptr;
    for (int v : {3, 2, 1}) list = push_front(list, v);
    for (const Node* n = list; n != nullptr; n = n->next) std::cout << n->value << " ";
    std::cout << "\n";
    free_list(list);
}
