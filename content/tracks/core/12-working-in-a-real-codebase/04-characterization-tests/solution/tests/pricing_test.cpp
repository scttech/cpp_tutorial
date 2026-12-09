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

TEST(PriceOrder, SingleItems) {
    EXPECT_EQ(cents(price("ana", {{"PEN", 1}})), 629LL);
    EXPECT_EQ(cents(price("ana", {{"PEN", 3}})), 889LL);
    EXPECT_EQ(cents(price("ana", {{"STICKER", 1}})), 606LL);
    EXPECT_EQ(cents(price("ana", {{"MUG", 1}})), 1472LL);
    EXPECT_EQ(cents(price("ana", {{"NOTEBOOK", 2}})), 1773LL);
    EXPECT_EQ(cents(price("ana", {{"LAMP", 1}})), 3612LL);
    EXPECT_EQ(cents(price("ana", {{"CHAIR", 1}})), 9741LL);
}

TEST(PriceOrder, BulkDiscountStartsAtTenOfOneItem) {
    EXPECT_EQ(cents(price("ana", {{"PEN", 9}})), 1668LL);
    EXPECT_EQ(cents(price("ana", {{"PEN", 10}})), 1733LL);
    EXPECT_EQ(cents(price("ana", {{"MUG", 10}})), 9246LL);
    EXPECT_EQ(cents(price("ana", {{"MUG", 11}})), 10170LL);
    EXPECT_EQ(cents(price("ana", {{"NOTEBOOK", 10}})), 5927LL);
    EXPECT_EQ(cents(price("ana", {{"MUG", 10}, {"PEN", 10}, {"STICKER", 10}})), 11497LL);
}

TEST(PriceOrder, Save10TakesTenPercentOff) {
    EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "SAVE10")), 850LL);
    EXPECT_EQ(cents(price("ana", {{"LAMP", 1}}, "SAVE10")), 3331LL);
}

TEST(PriceOrder, Save5TakesFiveDollarsOffButNeverMore) {
    EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "SAVE5")), 499LL);
    EXPECT_EQ(cents(price("ana", {{"STICKER", 1}}, "SAVE5")), 499LL);
}

TEST(PriceOrder, FreeShipCouponRemovesShipping) {
    EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "FREESHIP")), 390LL);
    EXPECT_EQ(cents(price("ana", {{"CHAIR", 1}}, "FREESHIP")), 9741LL);
}

TEST(PriceOrder, VipCustomersGetTwoPercentOff) {
    EXPECT_EQ(cents(price("VIP-ana", {{"PEN", 3}})), 881LL);
    EXPECT_EQ(cents(price("VIP-ana", {{"PEN", 3}}, "SAVE10")), 843LL);
    EXPECT_EQ(cents(price("VIP-ana", {{"PEN", 3}}, "SAVE5")), 499LL);
    EXPECT_EQ(cents(price("VIP-ana", {{"PEN", 3}}, "FREESHIP")), 382LL);
}

TEST(PriceOrder, ShippingByWeight) {
    EXPECT_EQ(cents(price("ana", {{"MUG", 1}, {"PEN", 10}})), 2706LL);  // 500 g is the last weight in the first shipping band
    EXPECT_EQ(cents(price("ana", {{"MUG", 1}, {"PEN", 11}})), 3130LL);  // 515 g: second band
    EXPECT_EQ(cents(price("ana", {{"LAMP", 1}, {"PEN", 13}})), 5217LL);  // still the second band
    EXPECT_EQ(cents(price("ana", {{"LAMP", 1}, {"PEN", 14}})), 5840LL);  // third band
    EXPECT_EQ(cents(price("ana", {{"CHAIR", 1}})), 9741LL);
}

TEST(PriceOrder, ShippingIsFreeAtFiftyDollarsOfItems) {
    EXPECT_EQ(cents(price("ana", {{"PEN", 3}, {"NOTEBOOK", 1}, {"MUG", 4}, {"STICKER", 6}})), 5413LL);  // exactly $50.00 of items: free shipping
    EXPECT_EQ(cents(price("ana", {{"PEN", 5}, {"NOTEBOOK", 4}, {"LAMP", 1}})), 6710LL);  // $49.99: pays shipping
    EXPECT_EQ(cents(price("ana", {{"PEN", 3}, {"NOTEBOOK", 1}, {"MUG", 4}, {"STICKER", 6}, {"STICKER", 1}}, "SAVE5")), 5777LL);  // the coupon takes the items under $50
}

TEST(PriceOrder, MixedOrders) {
    EXPECT_EQ(cents(price("ana", {{"PEN", 2}, {"MUG", 1}, {"NOTEBOOK", 3}})), 3493LL);
    EXPECT_EQ(cents(price("VIP-bo", {{"LAMP", 1}, {"PEN", 10}}, "SAVE10")), 4369LL);
    EXPECT_EQ(cents(price("cy", {{"MUG", 3}, {"STICKER", 12}, {"PEN", 1}}, "SAVE5")), 4529LL);
    EXPECT_EQ(cents(price("cy", {{"NOTEBOOK", 7}, {"MUG", 2}}, "SAVE10")), 6119LL);
    EXPECT_EQ(cents(price("VIP-di", {{"MUG", 10}, {"MUG", 10}})), 18121LL);
    EXPECT_EQ(cents(price("ed", {{"STICKER", 3}, {"STICKER", 4}})), 1249LL);
    EXPECT_EQ(cents(price("fy", {{"PEN", 11}, {"NOTEBOOK", 10}, {"STICKER", 10}}, "SAVE10")), 6302LL);
    EXPECT_EQ(cents(price("VIP-gu", {{"PEN", 1}}, "SAVE10")), 614LL);
    EXPECT_EQ(cents(price("hu", {{"NOTEBOOK", 1}}, "SAVE5")), 499LL);
}

TEST(PriceOrder, AnEmptyOrderCostsNothing) {
    EXPECT_EQ(cents(price("ana", {})), 0LL);
    EXPECT_EQ(cents(price("ana", {}, "SAVE10")), 0LL);
}

TEST(Quirks, CouponsAreMatchedByTheirFirstLetters) {
    EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "SAVE10XYZ")), 850LL);  // "SAVE10XYZ" counts as SAVE10
    EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "SAVE100")), 850LL);  // "SAVE100" starts with SAVE10
    EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "SAVE50")), 499LL);  // "SAVE50" starts with SAVE5
}

TEST(Quirks, FreeShipMustBeSpelledExactly) {
    EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "FREESHIPPING")), 889LL);  // not exactly FREESHIP: no free shipping
}

TEST(Quirks, CouponsAndVipPrefixAreCaseSensitive) {
    EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "save10")), 889LL);  // lower case: ignored
    EXPECT_EQ(cents(price("vip-ana", {{"PEN", 3}})), 889LL);  // lower case: no VIP discount
    EXPECT_EQ(cents(price("VIPana", {{"PEN", 3}})), 889LL);  // needs the dash: no VIP discount
    EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "BOGUS")), 889LL);  // an unknown coupon is silently ignored
}

TEST(Errors, AnOrderThatCannotBePricedGivesMinusOneAndAMessage) {
    char err[64];
    const Order unknown{1, "ana", {{"TEAPOT", 1}}, ""};
    EXPECT_EQ(cents(price_order(unknown, catalog(), err, sizeof err)), -100LL);
    EXPECT_STREQ(err, "unknown sku: TEAPOT");
    const Order zero{1, "ana", {{"PEN", 0}}, ""};
    EXPECT_EQ(cents(price_order(zero, catalog(), err, sizeof err)), -100LL);
    EXPECT_STREQ(err, "bad quantity for PEN");
    const Order negative{1, "ana", {{"PEN", -2}}, ""};
    EXPECT_EQ(cents(price_order(negative, catalog(), err, sizeof err)), -100LL);
    EXPECT_STREQ(err, "bad quantity for PEN");
}

TEST(Errors, TheFirstBadLineWinsAndAnUnknownSkuIsReportedBeforeItsQuantity) {
    EXPECT_EQ(error_of(Order{1, "ana", {{"PEN", 0}, {"TEAPOT", 1}}, ""}), "bad quantity for PEN");
    EXPECT_EQ(error_of(Order{1, "ana", {{"TEAPOT", 1}, {"PEN", 0}}, ""}), "unknown sku: TEAPOT");
    EXPECT_EQ(error_of(Order{1, "ana", {{"TEAPOT", 0}}, ""}), "unknown sku: TEAPOT");
}

TEST(Errors, AnOrderMayHaveTwentyLinesButNotTwentyOne) {
    std::vector<Line> lines(20, Line{"PEN", 1});
    EXPECT_GT(price("ana", lines), 0.0);
    lines.push_back(Line{"PEN", 1});
    char err[64];
    const Order too_many{1, "ana", lines, ""};
    EXPECT_EQ(cents(price_order(too_many, catalog(), err, sizeof err)), -100LL);
    EXPECT_STREQ(err, "too many lines (max 20)");
}

TEST(Errors, TheErrorBufferIsOptionalAndNeverOverrun) {
    const Order bad{1, "ana", {{"TEAPOT", 1}}, ""};
    EXPECT_EQ(cents(price_order(bad, catalog(), nullptr, 0)), -100LL);  // no buffer: fine
    char small[5] = {'x', 'x', 'x', 'x', 'x'};
    price_order(bad, catalog(), small, 5);
    EXPECT_STREQ(small, "unkn");  // cut to fit, and still terminated
    char untouched[4] = {'a', 'b', 'c', 'd'};
    price_order(bad, catalog(), untouched, 0);
    EXPECT_EQ(std::string(untouched, 4), "abcd");  // a size of 0 means "do not write"
}

TEST(Errors, TheBufferIsClearedOnSuccess) {
    char err[64] = "left over";
    const Order ok{1, "ana", {{"PEN", 1}}, ""};
    EXPECT_EQ(cents(price_order(ok, catalog(), err, sizeof err)), 629LL);
    EXPECT_STREQ(err, "");
}

TEST(Errors, LastPricingErrorRemembersTheLatestMessageAndSuccessClearsIt) {
    const Order bad{1, "ana", {{"TEAPOT", 1}}, ""};
    price_order(bad, catalog(), nullptr, 0);
    EXPECT_STREQ(last_pricing_error(), "unknown sku: TEAPOT");
    const Order ok{1, "ana", {{"PEN", 1}}, ""};
    price_order(ok, catalog(), nullptr, 0);
    EXPECT_STREQ(last_pricing_error(), "");
}

TEST(Errors, AMessageLongerThanTheInternalBufferIsCutAtSixtyThreeCharacters) {
    const Order bad{1, "ana", {{std::string(70, 'A'), 1}}, ""};
    price_order(bad, catalog(), nullptr, 0);
    EXPECT_EQ(std::strlen(last_pricing_error()), 63u);
    EXPECT_EQ(std::string(last_pricing_error()), "unknown sku: " + std::string(50, 'A'));
}
