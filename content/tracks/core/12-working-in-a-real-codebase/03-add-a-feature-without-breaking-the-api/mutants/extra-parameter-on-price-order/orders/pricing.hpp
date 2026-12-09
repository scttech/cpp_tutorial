// MUTANT: price_order gets a fifth, defaulted parameter: callers still compile, but the function other teams link against is gone
#pragma once

#include "orders/catalog.hpp"
#include "orders/types.hpp"

namespace orders {

// The price of an order in dollars: the items (after bulk and coupon discounts), plus tax, plus shipping.
// Rounded to cents. Returns -1.0 and writes a message into `error` (when it is not null; `error_size` bytes)
// if the order cannot be priced. An order with no lines costs 0.0.
double price_order(const Order& o, const Catalog& c, char* error, int error_size, bool gift_wrap = false);

// The message of the most recent price_order call ("" when it succeeded).
const char* last_pricing_error();

}  // namespace orders
