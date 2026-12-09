#pragma once

#include <string>

#include "orders/catalog.hpp"
#include "orders/types.hpp"

namespace orders {

// The text printed for a customer: one line per item, the coupon, and the total.
std::string format_receipt(const Order& o, const Catalog& c);

}  // namespace orders
