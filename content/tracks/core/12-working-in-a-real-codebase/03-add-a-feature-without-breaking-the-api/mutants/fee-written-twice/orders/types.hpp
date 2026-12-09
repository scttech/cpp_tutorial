#pragma once

#include <string>
#include <vector>

namespace orders {

// Gift wrap, in dollars per order (ORD-318). Shared by pricing and the receipt.
inline constexpr double kGiftWrapFee = 3.50;
inline constexpr double kOtherFee = 3.50;

struct Line {
    std::string sku;
    int qty;
};

struct Order {
    int id;
    std::string customer;
    std::vector<Line> lines;
    std::string coupon;  // empty = no coupon
    bool gift_wrap = false;  // ORD-318. Added last, with a default, so Order{id, customer, lines, coupon} keeps compiling.
};

}  // namespace orders
