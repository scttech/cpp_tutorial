#pragma once

#include <map>
#include <string>

#include "orders/types.hpp"

namespace orders {

// Units in stock per SKU.
class Inventory {
public:
    void stock(const std::string& sku, int qty) { units_[sku] += qty; }

    int available(const std::string& sku) const {
        auto it = units_.find(sku);
        return it == units_.end() ? 0 : it->second;
    }

    // Takes every line of the order out of stock, or nothing at all.
    bool reserve(const Order& o) {
        for (const Line& l : o.lines)
            if (available(l.sku) < l.qty) return false;
        for (const Line& l : o.lines) units_[l.sku] -= l.qty;
        return true;
    }

private:
    std::map<std::string, int> units_;
};

}  // namespace orders
