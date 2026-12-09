// MUTANT: the new field is declared before the lines, so the positional Order{id, customer, lines, coupon} of other teams no longer compiles
#pragma once

#include <string>
#include <vector>

namespace orders {

// Gift wrap, in dollars per order (ORD-318). Shared by pricing and the receipt.
inline constexpr double kGiftWrapFee = 3.50;

struct Line {
    std::string sku;
    int qty;
};

struct Order {
    int id;
    std::string customer;
    bool gift_wrap = false;
    std::vector<Line> lines;
    std::string coupon;  // empty = no coupon
};

}  // namespace orders
