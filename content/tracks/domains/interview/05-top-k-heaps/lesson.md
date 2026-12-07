# Top K and the Running Median: heaps

> **The interviewer says:** "Find the 10 largest numbers in a stream of a billion." Then: "Now give me the median after every number."

Sorting everything answers the first question in O(n log n) and needs the whole input in memory. A **heap** answers it in O(n log k) with only k numbers in memory, and two heaps answer the second one in O(log n) per number. Knowing *which* heap (min or max) and *why* is the whole question.

## Heaps in C++

`std::priority_queue<T>` is a binary heap with `push`, `pop` and `top`, each O(log n) (`top` O(1)). By default it is a **max-heap**: `top()` is the largest. For a min-heap pass a comparator: `std::priority_queue<T, std::vector<T>, std::greater<T>>`. (Or use `std::push_heap` / `std::pop_heap` on a `std::vector` yourself.)

## Talk it through

**K largest.** Keep a **min-heap** of the k largest seen so far. Its top is the *smallest* of them: the bar a new number must clear. For each number: if the heap has fewer than k, push it; otherwise, if it beats the top, pop the top and push it. Most numbers lose to the top after one comparison. O(n log k) time, O(k) memory. (A max-heap of everything works too, but holds all n.)

**Top k frequent words.** Count with a hash map (O(n)), then select the k best (word, count) pairs with a heap, as above. "Best" means a higher count, and for equal counts the alphabetically **smaller** word: put that rule in the comparator.

**Running median.** Split the numbers seen so far into two halves: a **max-heap** of the lower half and a **min-heap** of the upper half, kept within one element of the same size. The median is the top of the bigger heap, or the average of the two tops. Each `add` is O(log n); `median` is O(1).

## Your task

`score.hpp` defines `Score`, a number whose `<` and `>` count how many times they are called: the Fast tier uses that count.

In `topk.hpp`:

| Function | Returns |
|---|---|
| `k_largest(values, k)` | the k largest scores, largest first (all of them if there are fewer than k) |
| `top_k_frequent(words, k)` | the k most frequent words, most frequent first; equal counts in alphabetical order |
| `RunningMedian` | `add(x)` and `median()`: the median of everything added (the mean of the two middle values for an even count); `median()` of nothing is 0 |

## The tiers

- **Works**: small examples of each.
- **Robust**: k of 0, k larger than the input, duplicates, ties, negative numbers, `INT_MAX` medians.
- **Fast**: the 10 largest of a million scores with at most 5 comparisons per score (a full sort needs about 20), a million words, and a million medians.
