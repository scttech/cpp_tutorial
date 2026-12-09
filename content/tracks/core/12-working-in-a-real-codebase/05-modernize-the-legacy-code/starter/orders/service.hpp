#pragma once

#include <string>

#include "orders/catalog.hpp"
#include "orders/inventory.hpp"
#include "orders/types.hpp"

namespace orders {

struct PlaceResult {
    bool ok;
    double total;         // 0 when the order was rejected
    std::string message;  // "ok", or why the order was rejected
};

// Accepts or rejects orders: prices them, then takes the stock.
class OrderService {
public:
    OrderService(const Catalog& catalog, Inventory& inventory) : catalog_(catalog), inventory_(inventory) {}

    PlaceResult place(const Order& o);

private:
    const Catalog& catalog_;
    Inventory& inventory_;
};

}  // namespace orders
