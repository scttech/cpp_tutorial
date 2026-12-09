// MUTANT: the loop over the lines is an index loop again
// Pricing. Every team calls price_order(); what it returns must not change.
#include "orders/pricing.hpp"

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <string>
#include <string_view>

#include "orders/shipping.hpp"

namespace orders {

namespace {

constexpr double kTaxRate = 0.0825;
constexpr int kBulkQty = 10;
constexpr double kBulkPct = 0.05;
constexpr double kVipPct = 0.02;
constexpr double kFreeShipOver = 50.0;
constexpr std::size_t kMaxLines = 20;
constexpr std::size_t kMaxMessage = 63;  // the stored message was always cut to 63 characters

std::string g_last_error;

double round2(double x) { return std::floor(x * 100.0 + 0.5) / 100.0; }

bool starts_with(std::string_view text, std::string_view prefix) { return text.substr(0, prefix.size()) == prefix; }

// Records the message in last_pricing_error() and, when the caller gave one, in their buffer.
void fail(char* error, int error_size, const std::string& message) {
    g_last_error = message.substr(0, kMaxMessage);
    if (error != nullptr && error_size > 0) {
        const std::size_t room = static_cast<std::size_t>(error_size) - 1;
        const std::size_t n = std::min(g_last_error.size(), room);
        g_last_error.copy(error, n);
        error[n] = '\0';
    }
}

}  // namespace

const char* last_pricing_error() { return g_last_error.c_str(); }

double price_order(const Order& o, const Catalog& c, char* error, int error_size) {
    g_last_error.clear();
    if (error != nullptr && error_size > 0) error[0] = '\0';
    if (o.lines.empty()) return 0.0;
    if (o.lines.size() > kMaxLines) {
        fail(error, error_size, "too many lines (max 20)");
        return -1.0;
    }

    double subtotal = 0;
    int weight = 0;
    for (std::size_t i = 0; i < o.lines.size(); ++i) {
        const Line& l = o.lines[i];
        const Product* p = c.find(l.sku);
        if (p == nullptr) {
            fail(error, error_size, "unknown sku: " + l.sku);
            return -1.0;
        }
        if (l.qty <= 0) {
            fail(error, error_size, "bad quantity for " + l.sku);
            return -1.0;
        }
        double line = p->price_cents * l.qty / 100.0;
        if (l.qty >= kBulkQty) line = round2(line * (1.0 - kBulkPct));
        subtotal += line;
        weight += p->weight_g * l.qty;
    }

    double discount = 0;
    bool free_ship = false;
    const std::string_view coupon = o.coupon;
    if (starts_with(coupon, "SAVE10"))
        discount = round2(subtotal * 0.10);
    else if (starts_with(coupon, "SAVE5"))
        discount = std::min(subtotal, 5.0);
    else if (coupon == "FREESHIP")
        free_ship = true;
    if (starts_with(o.customer, "VIP-")) discount += round2((subtotal - discount) * kVipPct);

    const double net = subtotal - discount;
    const double tax = round2(net * kTaxRate);
    const double ship = (free_ship || net >= kFreeShipOver) ? 0.0 : shipping_cost(weight);
    return round2(net + tax + ship);
}

}  // namespace orders
