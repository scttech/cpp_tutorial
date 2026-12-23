#pragma once

#include <cstddef>

// One link of a singly linked list. The list is just a pointer to its first node (the "head");
// an empty list is a null head. Each node is allocated on the heap with `new`.
struct Node {
    int value;
    Node* next;  // the following node, or nullptr at the end
};

// The functions you write in this lesson, each in its own file.
Node* push_front(Node* head, int value);
Node* push_back(Node* head, int value);
std::size_t list_length(const Node* head);
Node* list_find(Node* head, int value);
Node* remove_first(Node* head, int value);
Node* list_reverse(Node* head);
void free_list(Node* head);
int* find_max(int* first, int* last);
void increment_all(int* first, int* last);
