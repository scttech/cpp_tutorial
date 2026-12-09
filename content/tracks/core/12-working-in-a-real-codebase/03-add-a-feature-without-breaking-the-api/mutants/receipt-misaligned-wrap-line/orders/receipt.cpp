// MUTANT: the gift wrap amount is not lined up with the items
#include "orders/receipt.hpp"

#include <cstdio>

#include "orders/pricing.hpp"

namespace orders {

std::string format_receipt(const Order& o, const Catalog& c) {
    char buf[256];
    std::string out;
    snprintf(buf, sizeof buf, "Order #%d for %s\n", o.id, o.customer.c_str());
    out += buf;
    for (const Line& l : o.lines) {
        const Product* p = c.find(l.sku);
        if (p == nullptr) continue;
        snprintf(buf, sizeof buf, "  %2d x %-10s %8.2f\n", l.qty, p->name.c_str(), p->price_cents * l.qty / 100.0);
        out += buf;
    }
    if (o.gift_wrap) {
        snprintf(buf, sizeof buf, "  %-12s %8.2f\n", "Gift wrap", kGiftWrapFee);
        out += buf;
    }
    if (!o.coupon.empty()) {
        snprintf(buf, sizeof buf, "  coupon %s\n", o.coupon.c_str());
        out += buf;
    }
    const double total = price_order(o, c, nullptr, 0);
    if (total < 0) {
        out += "  (cannot price this order)\n";
    } else {
        snprintf(buf, sizeof buf, "  Total %17.2f\n", total);
        out += buf;
    }
    return out;
}

}  // namespace orders
