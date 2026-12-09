#include "orders/service.hpp"

#include "orders/pricing.hpp"

namespace orders {

PlaceResult OrderService::place(const Order& o) {
    if (o.lines.empty()) return {false, 0.0, "empty order"};
    char err[64];
    const double total = price_order(o, catalog_, err, sizeof err);
    if (total < 0) return {false, 0.0, err};
    if (!inventory_.reserve(o)) return {false, 0.0, "out of stock"};
    return {true, total, "ok"};
}

}  // namespace orders
