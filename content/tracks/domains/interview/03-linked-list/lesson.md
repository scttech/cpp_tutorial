# Linked Lists: reversal and cycles

> **The interviewer says:** "Reverse a singly linked list. Then: how would you tell whether a list has a cycle?"

Linked lists are rare in production C++ (a `std::vector` is almost always faster), but they are everywhere in interviews because they test whether you can manipulate pointers without losing track of anything. Draw boxes and arrows, and say each step out loud.

`node.hpp` gives you the node:

```cpp
struct Node {
    int value = 0;
    Node* next = nullptr;
};
```

The tests own every node (they live in a `std::vector<Node>`): you only relink `next` pointers. Never `new` or `delete` a node.

## Talk it through

**Reverse.** Walk the list once with three pointers: `prev` (the reversed part so far, initially `nullptr`), `cur`, and `next`. At each node: **save `cur->next` first**, point `cur->next` at `prev`, then advance both. When `cur` is null, `prev` is the new head. O(n) time, O(1) memory. The recursive version is shorter, but it uses one stack frame per node: a million-node list overflows the stack.

**Middle.** Two pointers: `slow` moves one step, `fast` two. When `fast` runs off the end, `slow` is in the middle.

**Cycle.** A list with a cycle never ends, so "walk until null" loops forever. You could remember every node in a `std::unordered_set`: O(n) memory. **Floyd's algorithm** uses the same slow/fast pair: if there is a cycle, the fast pointer laps the slow one and they meet; if not, `fast` reaches null. O(n) time, **O(1) memory**.

**Where the cycle starts** (a common follow-up): after they meet, move one pointer back to the head and advance both **one step at a time**: they meet again exactly at the first node of the cycle. (Why: if the cycle starts `a` steps from the head and they met `b` steps into the cycle, the distances work out so that `a` more steps from the meeting point land on the cycle's start.)

## Your task

In `list.hpp`:

| Function | Returns |
|---|---|
| `reverse(head)` | the new head after reversing the list in place (`nullptr` for an empty list) |
| `middle(head)` | the middle node; for an even length, the **second** of the two middle nodes; `nullptr` for an empty list |
| `has_cycle(head)` | whether following `next` from `head` ever revisits a node |
| `cycle_start(head)` | the first node of the cycle, or `nullptr` if there is none |

`middle` may assume the list has no cycle.

## The tiers

- **Works**: short lists, a cycle, no cycle.
- **Robust**: empty lists, one node, a node pointing to itself, a cycle back to the head, even and odd lengths.
- **Fast**: a million nodes. Reversal must not recurse, and cycle detection must not allocate memory at all.
