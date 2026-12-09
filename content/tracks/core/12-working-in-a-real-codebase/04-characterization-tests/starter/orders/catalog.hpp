#pragma once

#include <map>
#include <string>
#include <utility>

namespace orders {

struct Product {
    std::string name;
    int price_cents;
    int weight_g;
};

class Catalog {
public:
    void add(const std::string& sku, Product p) { items_[sku] = std::move(p); }

    // nullptr when the SKU is not sold.
    const Product* find(const std::string& sku) const {
        auto it = items_.find(sku);
        return it == items_.end() ? nullptr : &it->second;
    }

private:
    std::map<std::string, Product> items_;
};

// The catalog used by main.cpp and the tests.
inline Catalog demo_catalog() {
    Catalog c;
    c.add("PEN", {"Pen", 120, 15});
    c.add("NOTEBOOK", {"Notebook", 450, 300});
    c.add("MUG", {"Mug", 899, 350});
    c.add("LAMP", {"Lamp", 2599, 1800});
    c.add("CHAIR", {"Chair", 8999, 7500});
    c.add("STICKER", {"Sticker", 99, 2});
    return c;
}

}  // namespace orders
