// MUTANT: the free-shipping test looks at the items plus the wrap
// Pricing. Written in 2009 for the first shop; every team calls price_order() now.
#include "orders/pricing.hpp"

#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>

#include "orders/shipping.hpp"

#define TAX_RATE 0.0825
#define BULK_QTY 10
#define BULK_PCT 0.05
#define VIP_PCT 0.02
#define FREE_SHIP_OVER 50.0
#define MAX_LINES 20

namespace orders {

static char g_last_error[64];

const char* last_pricing_error() { return g_last_error; }

static double round2(double x) { return std::floor(x * 100.0 + 0.5) / 100.0; }

static void fail(char* error, int error_size, const char* fmt, const char* arg) {
    char* msg = (char*)malloc(64);
    snprintf(msg, 64, fmt, arg);
    strncpy(g_last_error, msg, sizeof(g_last_error) - 1);
    g_last_error[sizeof(g_last_error) - 1] = 0;
    if (error != NULL && error_size > 0) {
        strncpy(error, msg, error_size - 1);
        error[error_size - 1] = 0;
    }
    free(msg);
}

double price_order(const Order& o, const Catalog& c, char* error, int error_size) {
    g_last_error[0] = 0;
    if (error != NULL && error_size > 0) error[0] = 0;
    if (o.lines.empty()) return 0.0;
    if (o.lines.size() > MAX_LINES) {
        fail(error, error_size, "too many lines (max 20)%s", "");
        return -1.0;
    }

    double subtotal = 0;
    int weight = 0;
    for (size_t i = 0; i < o.lines.size(); i++) {
        const Line& l = o.lines[i];
        const Product* p = c.find(l.sku);
        if (p == NULL) {
            fail(error, error_size, "unknown sku: %s", l.sku.c_str());
            return -1.0;
        }
        if (l.qty <= 0) {
            fail(error, error_size, "bad quantity for %s", l.sku.c_str());
            return -1.0;
        }
        double line = p->price_cents * l.qty / 100.0;
        if (l.qty >= BULK_QTY) line = round2(line * (1.0 - BULK_PCT));
        subtotal += line;
        weight += p->weight_g * l.qty;
    }

    double discount = 0;
    bool free_ship = false;
    const char* cp = o.coupon.c_str();
    if (strncmp(cp, "SAVE10", 6) == 0)
        discount = round2(subtotal * 0.10);
    else if (strncmp(cp, "SAVE5", 5) == 0)
        discount = subtotal < 5.0 ? subtotal : 5.0;
    else if (strcmp(cp, "FREESHIP") == 0)
        free_ship = true;
    if (strncmp(o.customer.c_str(), "VIP-", 4) == 0) discount += round2((subtotal - discount) * VIP_PCT);

    double net = subtotal - discount;
    double tax = round2(net * TAX_RATE);
    double ship = (free_ship || net + (o.gift_wrap ? kGiftWrapFee : 0.0) >= FREE_SHIP_OVER) ? 0.0 : shipping_cost(weight);
    // Gift wrap is not taxed, not discounted and not part of the free-shipping test, so it is added at the very end.
    double wrap = o.gift_wrap ? kGiftWrapFee : 0.0;
    return round2(net + tax + ship + wrap);
}

}  // namespace orders
