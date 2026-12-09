#pragma once

#include <string>
#include <vector>

namespace orders {

struct Line {
    std::string sku;
    int qty;
};

struct Order {
    int id;
    std::string customer;
    std::vector<Line> lines;
    std::string coupon;  // empty = no coupon
};

}  // namespace orders
