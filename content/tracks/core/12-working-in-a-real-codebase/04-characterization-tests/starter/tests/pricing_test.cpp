#include <gtest/gtest.h>

#include <cmath>
#include <cstring>
#include <string>
#include <utility>
#include <vector>

#include "orders/pricing.hpp"

// These tests do not say what pricing SHOULD do. They record what price_order() DOES today, quirks included,
// so that whoever modernizes pricing.cpp next knows at once if they changed a single cent.

using namespace orders;

namespace {

const Catalog& catalog() {
    static const Catalog c = demo_catalog();
    return c;
}

// The price in whole cents. Comparing cents avoids comparing doubles with ==.
long long cents(double dollars) { return std::llround(dollars * 100.0); }

double price(const std::string& customer, std::vector<Line> lines, const std::string& coupon = "") {
    const Order o{1, customer, std::move(lines), coupon};
    return price_order(o, catalog(), nullptr, 0);
}

std::string error_of(const Order& o) {
    char err[64];
    price_order(o, catalog(), err, sizeof err);
    return err;
}

}  // namespace

// Your turn. This test is a guess. It is wrong on purpose: run the tests, read what price_order() really returns in the
// failure message, and write THAT down (the failure shows "Which is: ..."). Then keep going: see lesson.md for the cases.
TEST(PriceOrder, OnePen) {
    EXPECT_EQ(cents(price("ana", {{"PEN", 1}})), 0LL);
}
