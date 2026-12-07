// Linked lists on a few examples. Read-only. Press Run.
#include <iostream>
#include <vector>

#include "list.hpp"

using interview::Node;

static void print(const Node* n) {
    for (; n != nullptr; n = n->next) std::cout << n->value << (n->next ? " -> " : "");
    std::cout << "\n";
}

int main() {
    std::vector<Node> nodes(5);
    for (int i = 0; i < 5; ++i) {
        nodes[i].value = i + 1;
        nodes[i].next = i + 1 < 5 ? &nodes[i + 1] : nullptr;
    }
    print(&nodes[0]);
    const Node* mid = interview::middle(&nodes[0]);
    std::cout << "middle: " << (mid ? mid->value : -1) << "\n";
    Node* head = interview::reverse(&nodes[0]);
    print(head);

    nodes[0].next = &nodes[2];  // after the reversal nodes[0] (value 1) is the tail: point it back at 3
    const Node* start = interview::cycle_start(head);
    std::cout << "cycle: " << (interview::has_cycle(head) ? "yes" : "no") << ", starting at " << (start ? start->value : -1) << "\n";
}
