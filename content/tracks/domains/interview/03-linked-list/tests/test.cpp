#define ZTH_TRACK_ALLOCATIONS
#include <cstddef>
#include <vector>

#include "list.hpp"
#include "zth_test.hpp"

using interview::Node;

// n nodes with values 0..n-1, linked in order. If loop_to >= 0, the last node points back to node loop_to.
static std::vector<Node> make(std::size_t n, long loop_to = -1) {
    std::vector<Node> v(n);
    for (std::size_t i = 0; i < n; ++i) {
        v[i].value = static_cast<int>(i);
        v[i].next = i + 1 < n ? &v[i + 1] : nullptr;
    }
    if (n > 0 && loop_to >= 0) v[n - 1].next = &v[static_cast<std::size_t>(loop_to)];
    return v;
}
static std::vector<int> values(const Node* n, std::size_t limit = 100) {
    std::vector<int> out;
    for (; n != nullptr && out.size() < limit; n = n->next) out.push_back(n->value);
    return out;
}

// ---- Works ---------------------------------------------------------------------------------------
ZTH_TEST("works", "reverse 0 -> 1 -> 2 -> 3 gives 3 -> 2 -> 1 -> 0") {
    auto v = make(4);
    Node* head = interview::reverse(&v[0]);
    ZTH_EXPECT_TRUE(values(head) == (std::vector<int>{3, 2, 1, 0}));
    ZTH_EXPECT_TRUE(v[0].next == nullptr);
}
ZTH_TEST("works", "middle of 5 nodes is node 2; of 6 nodes, node 3 (the second middle)") {
    auto five = make(5);
    ZTH_EXPECT_EQ(interview::middle(&five[0])->value, 2);
    auto six = make(6);
    ZTH_EXPECT_EQ(interview::middle(&six[0])->value, 3);
}
ZTH_TEST("works", "has_cycle finds a cycle and says no for a plain list") {
    auto loop = make(6, 2);
    ZTH_EXPECT_TRUE(interview::has_cycle(&loop[0]));
    auto plain = make(6);
    ZTH_EXPECT_FALSE(interview::has_cycle(&plain[0]));
}
ZTH_TEST("works", "cycle_start returns the node the tail points back to") {
    auto loop = make(6, 2);
    ZTH_EXPECT_TRUE(interview::cycle_start(&loop[0]) == &loop[2]);
    auto plain = make(6);
    ZTH_EXPECT_TRUE(interview::cycle_start(&plain[0]) == nullptr);
}

// ---- Robust --------------------------------------------------------------------------------------
ZTH_TEST("robust", "the empty list: reverse, middle and cycle_start give nullptr, no cycle") {
    ZTH_EXPECT_TRUE(interview::reverse(nullptr) == nullptr);
    ZTH_EXPECT_TRUE(interview::middle(nullptr) == nullptr);
    ZTH_EXPECT_FALSE(interview::has_cycle(nullptr));
    ZTH_EXPECT_TRUE(interview::cycle_start(nullptr) == nullptr);
}
ZTH_TEST("robust", "one node: reverse returns it, it is the middle, no cycle") {
    auto one = make(1);
    ZTH_EXPECT_TRUE(interview::reverse(&one[0]) == &one[0]);
    ZTH_EXPECT_TRUE(one[0].next == nullptr);
    ZTH_EXPECT_TRUE(interview::middle(&one[0]) == &one[0]);
    ZTH_EXPECT_FALSE(interview::has_cycle(&one[0]));
}
ZTH_TEST("robust", "two nodes: reversed, and the middle is the second") {
    auto two = make(2);
    ZTH_EXPECT_TRUE(interview::middle(&two[0]) == &two[1]);
    Node* head = interview::reverse(&two[0]);
    ZTH_EXPECT_TRUE(values(head) == (std::vector<int>{1, 0}));
}
ZTH_TEST("robust", "a node pointing to itself is a cycle starting at that node") {
    auto self = make(1, 0);
    ZTH_EXPECT_TRUE(interview::has_cycle(&self[0]));
    ZTH_EXPECT_TRUE(interview::cycle_start(&self[0]) == &self[0]);
    auto tail = make(4, 3);
    ZTH_EXPECT_TRUE(interview::cycle_start(&tail[0]) == &tail[3]);
}
ZTH_TEST("robust", "a cycle back to the head, and cycles of every start position") {
    for (std::size_t n : {2u, 3u, 7u, 10u}) {
        for (std::size_t s = 0; s < n; ++s) {
            auto v = make(n, static_cast<long>(s));
            ZTH_EXPECT_TRUE(interview::has_cycle(&v[0]));
            ZTH_EXPECT_TRUE(interview::cycle_start(&v[0]) == &v[s]);
        }
        auto plain = make(n);
        ZTH_EXPECT_FALSE(interview::has_cycle(&plain[0]));
    }
}
ZTH_TEST("robust", "reversing twice gives the original order back") {
    auto v = make(7);
    Node* head = interview::reverse(interview::reverse(&v[0]));
    ZTH_EXPECT_TRUE(head == &v[0]);
    ZTH_EXPECT_TRUE(values(head) == (std::vector<int>{0, 1, 2, 3, 4, 5, 6}));
}

// ---- Fast ----------------------------------------------------------------------------------------
ZTH_TEST("fast", "reverse a million nodes (a loop: recursion would overflow the stack)") {
    auto v = make(1'000'000);
    Node* head = interview::reverse(&v[0]);
    ZTH_EXPECT_TRUE(head == &v[999'999]);
    ZTH_EXPECT_TRUE(head->next == &v[999'998]);
    ZTH_EXPECT_TRUE(v[0].next == nullptr);
    ZTH_EXPECT_TRUE(interview::middle(head) == &v[499'999]);
}
ZTH_TEST("fast", "cycle detection on a million nodes allocates nothing (O(1) memory)") {
    auto loop = make(1'000'000, 123'456);
    auto plain = make(1'000'000);
    zth::mem::Scope scope;
    const bool a = interview::has_cycle(&loop[0]);
    const bool b = interview::has_cycle(&plain[0]);
    const Node* s = interview::cycle_start(&loop[0]);
    ZTH_EXPECT_ALLOCS_AT_MOST(scope, 0);
    ZTH_EXPECT_TRUE(a);
    ZTH_EXPECT_FALSE(b);
    ZTH_EXPECT_TRUE(s == &loop[123'456]);
}
