#include <cmath>
#include <cstring>
#include <string>
#include <utility>
#include <vector>

#include "orders/catalog.hpp"
#include "orders/pricing.hpp"
#include "orders/receipt.hpp"
#include "orders/service.hpp"
#include "partners/partners.hpp"
#include "zth_test.hpp"

using namespace orders;

namespace {

// The function other teams call. If its signature changes, this line stops compiling.
double (*const kLegacyPriceOrder)(const Order&, const Catalog&, char*, int) = &orders::price_order;
const char* (*const kLegacyLastError)() = &orders::last_pricing_error;

const Catalog& catalog() {
    static const Catalog c = demo_catalog();
    return c;
}

long long cents(double dollars) { return std::llround(dollars * 100.0); }

double price(const std::string& customer, std::vector<Line> lines, const std::string& coupon = "") {
    const Order o{1, customer, std::move(lines), coupon};
    return kLegacyPriceOrder(o, catalog(), nullptr, 0);
}

std::string error_of(const Order& o) {
    char err[64];
    kLegacyPriceOrder(o, catalog(), err, sizeof err);
    return err;
}

std::string code_of(const char* file) { return ::zth::strip_comments_and_literals(::zth::read_file(file)); }

// The source without spaces, so that "( char * )" and "(char*)" look the same.
std::string squeezed(const std::string& code) {
    std::string s;
    for (char c : code)
        if (c != ' ' && c != '\t' && c != '\n' && c != '\r') s += c;
    return s;
}

}  // namespace

ZTH_TEST("works", "a single item costs what it did before") {
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 1}})), 629LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 3}})), 889LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"STICKER", 1}})), 606LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"MUG", 1}})), 1472LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"NOTEBOOK", 2}})), 1773LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"LAMP", 1}})), 3612LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"CHAIR", 1}})), 9741LL);
}

ZTH_TEST("works", "ten or more of an item get the bulk discount") {
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 9}})), 1668LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 10}})), 1733LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"MUG", 10}})), 9246LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"MUG", 11}})), 10170LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"NOTEBOOK", 10}})), 5927LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"MUG", 10}, {"PEN", 10}, {"STICKER", 10}})), 11497LL);
}

ZTH_TEST("works", "SAVE10, SAVE5 and FREESHIP") {
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "SAVE10")), 850LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"LAMP", 1}}, "SAVE10")), 3331LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "SAVE5")), 499LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"STICKER", 1}}, "SAVE5")), 499LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "FREESHIP")), 390LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"CHAIR", 1}}, "FREESHIP")), 9741LL);
}

ZTH_TEST("works", "VIP customers get two percent off") {
    ZTH_EXPECT_EQ(cents(price("VIP-ana", {{"PEN", 3}})), 881LL);
    ZTH_EXPECT_EQ(cents(price("VIP-ana", {{"PEN", 3}}, "SAVE10")), 843LL);
    ZTH_EXPECT_EQ(cents(price("VIP-ana", {{"PEN", 3}}, "SAVE5")), 499LL);
    ZTH_EXPECT_EQ(cents(price("VIP-ana", {{"PEN", 3}}, "FREESHIP")), 382LL);
}

ZTH_TEST("works", "shipping by weight") {
    ZTH_EXPECT_EQ(cents(price("ana", {{"MUG", 1}, {"PEN", 10}})), 2706LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"MUG", 1}, {"PEN", 11}})), 3130LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"LAMP", 1}, {"PEN", 13}})), 5217LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"LAMP", 1}, {"PEN", 14}})), 5840LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"CHAIR", 1}})), 9741LL);
}

ZTH_TEST("works", "mixed orders") {
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 2}, {"MUG", 1}, {"NOTEBOOK", 3}})), 3493LL);
    ZTH_EXPECT_EQ(cents(price("VIP-bo", {{"LAMP", 1}, {"PEN", 10}}, "SAVE10")), 4369LL);
    ZTH_EXPECT_EQ(cents(price("cy", {{"MUG", 3}, {"STICKER", 12}, {"PEN", 1}}, "SAVE5")), 4529LL);
    ZTH_EXPECT_EQ(cents(price("cy", {{"NOTEBOOK", 7}, {"MUG", 2}}, "SAVE10")), 6119LL);
    ZTH_EXPECT_EQ(cents(price("VIP-di", {{"MUG", 10}, {"MUG", 10}})), 18121LL);
    ZTH_EXPECT_EQ(cents(price("ed", {{"STICKER", 3}, {"STICKER", 4}})), 1249LL);
    ZTH_EXPECT_EQ(cents(price("fy", {{"PEN", 11}, {"NOTEBOOK", 10}, {"STICKER", 10}}, "SAVE10")), 6302LL);
    ZTH_EXPECT_EQ(cents(price("VIP-gu", {{"PEN", 1}}, "SAVE10")), 614LL);
    ZTH_EXPECT_EQ(cents(price("hu", {{"NOTEBOOK", 1}}, "SAVE5")), 499LL);
}

ZTH_TEST("works", "an empty order costs nothing") {
    ZTH_EXPECT_EQ(cents(price("ana", {})), 0LL);
    ZTH_EXPECT_EQ(cents(price("ana", {}, "SAVE10")), 0LL);
}

ZTH_TEST("robust", "free shipping starts at exactly $50.00 of items") {
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 3}, {"NOTEBOOK", 1}, {"MUG", 4}, {"STICKER", 6}})), 5413LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 5}, {"NOTEBOOK", 4}, {"LAMP", 1}})), 6710LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 3}, {"NOTEBOOK", 1}, {"MUG", 4}, {"STICKER", 6}, {"STICKER", 1}}, "SAVE5")), 5777LL);
}

ZTH_TEST("robust", "coupons are matched by their first letters: SAVE10XYZ, SAVE100, SAVE50") {
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "SAVE10XYZ")), 850LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "SAVE100")), 850LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "SAVE50")), 499LL);
}

ZTH_TEST("robust", "FREESHIPPING and lower case codes are not accepted") {
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "FREESHIPPING")), 889LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "save10")), 889LL);
    ZTH_EXPECT_EQ(cents(price("ana", {{"PEN", 3}}, "BOGUS")), 889LL);
}

ZTH_TEST("robust", "the VIP prefix is case sensitive and needs its dash") {
    ZTH_EXPECT_EQ(cents(price("vip-ana", {{"PEN", 3}})), 889LL);
    ZTH_EXPECT_EQ(cents(price("VIPana", {{"PEN", 3}})), 889LL);
}

ZTH_TEST("works", "an order that cannot be priced gives -1 and a message") {
    char err[64];
    const Order unknown{1, "ana", {{"TEAPOT", 1}}, ""};
    ZTH_EXPECT_EQ(cents(kLegacyPriceOrder(unknown, catalog(), err, sizeof err)), -100LL);
    ZTH_EXPECT_EQ(std::string(err), std::string("unknown sku: TEAPOT"));
    const Order zero{1, "ana", {{"PEN", 0}}, ""};
    ZTH_EXPECT_EQ(cents(kLegacyPriceOrder(zero, catalog(), err, sizeof err)), -100LL);
    ZTH_EXPECT_EQ(std::string(err), std::string("bad quantity for PEN"));
}

ZTH_TEST("works", "partners: the storefront and billing code still print the same text") {
    Inventory stock;
    stock.stock("PEN", 100);
    stock.stock("LAMP", 2);
    OrderService service(catalog(), stock);
    ZTH_EXPECT_EQ(storefront_checkout(service, 1, "ana", {{"PEN", 3}}, ""), std::string("OK 8.89"));
    ZTH_EXPECT_EQ(storefront_checkout(service, 2, "ana", {{"TEAPOT", 1}}, ""), std::string("REJECTED: unknown sku: TEAPOT"));
    const Order o{3, "ana", {{"PEN", 3}}, "SAVE10"};
    ZTH_EXPECT_EQ(cents(invoice_amount(o, catalog())), 850LL);
}

ZTH_TEST("robust", "the first bad line wins; an unknown SKU is reported before its quantity") {
    ZTH_EXPECT_EQ(error_of(Order{1, "ana", {{"PEN", 0}, {"TEAPOT", 1}}, ""}), std::string("bad quantity for PEN"));
    ZTH_EXPECT_EQ(error_of(Order{1, "ana", {{"TEAPOT", 1}, {"PEN", 0}}, ""}), std::string("unknown sku: TEAPOT"));
    ZTH_EXPECT_EQ(error_of(Order{1, "ana", {{"TEAPOT", 0}}, ""}), std::string("unknown sku: TEAPOT"));
    ZTH_EXPECT_EQ(error_of(Order{1, "ana", {{"PEN", -2}}, ""}), std::string("bad quantity for PEN"));
}

ZTH_TEST("robust", "20 lines are priced, 21 are rejected with a message") {
    std::vector<Line> lines(20, Line{"PEN", 1});
    ZTH_EXPECT_TRUE(price("ana", lines) > 0.0);
    lines.push_back(Line{"PEN", 1});
    char err[64];
    const Order too_many{1, "ana", lines, ""};
    ZTH_EXPECT_EQ(cents(kLegacyPriceOrder(too_many, catalog(), err, sizeof err)), -100LL);
    ZTH_EXPECT_EQ(std::string(err), std::string("too many lines (max 20)"));
}

ZTH_TEST("robust", "the error buffer is optional, never overrun, and cut to fit") {
    const Order bad{1, "ana", {{"TEAPOT", 1}}, ""};
    ZTH_EXPECT_EQ(cents(kLegacyPriceOrder(bad, catalog(), nullptr, 0)), -100LL);
    char small[5] = {'x', 'x', 'x', 'x', 'x'};
    kLegacyPriceOrder(bad, catalog(), small, 5);
    ZTH_EXPECT_EQ(std::string(small), std::string("unkn"));
    char untouched[4] = {'a', 'b', 'c', 'd'};
    kLegacyPriceOrder(bad, catalog(), untouched, 0);
    ZTH_EXPECT_EQ(std::string(untouched, 4), std::string("abcd"));
    char one[3] = {'x', 'x', 'x'};
    kLegacyPriceOrder(bad, catalog(), one, 1);
    ZTH_EXPECT_EQ(static_cast<int>(one[0]), 0);
    ZTH_EXPECT_EQ(static_cast<int>(one[1]), static_cast<int>('x'));
}

ZTH_TEST("robust", "a successful call empties the caller's buffer") {
    char err[64] = "left over";
    const Order ok{1, "ana", {{"PEN", 1}}, ""};
    ZTH_EXPECT_EQ(cents(kLegacyPriceOrder(ok, catalog(), err, sizeof err)), 629LL);
    ZTH_EXPECT_EQ(std::string(err), std::string(""));
    char empty_order[64] = "left over";
    kLegacyPriceOrder(Order{1, "ana", {}, ""}, catalog(), empty_order, sizeof empty_order);
    ZTH_EXPECT_EQ(std::string(empty_order), std::string(""));
}

ZTH_TEST("robust", "last_pricing_error() remembers the latest message and a success clears it") {
    const Order bad{1, "ana", {{"TEAPOT", 1}}, ""};
    kLegacyPriceOrder(bad, catalog(), nullptr, 0);
    ZTH_EXPECT_EQ(std::string(kLegacyLastError()), std::string("unknown sku: TEAPOT"));
    const Order ok{1, "ana", {{"PEN", 1}}, ""};
    kLegacyPriceOrder(ok, catalog(), nullptr, 0);
    ZTH_EXPECT_EQ(std::string(kLegacyLastError()), std::string(""));
}

ZTH_TEST("robust", "a message longer than 63 characters is cut at 63") {
    const Order bad{1, "ana", {{std::string(70, 'A'), 1}}, ""};
    kLegacyPriceOrder(bad, catalog(), nullptr, 0);
    ZTH_EXPECT_EQ(std::strlen(kLegacyLastError()), std::size_t{63});
    ZTH_EXPECT_EQ(std::string(kLegacyLastError()), "unknown sku: " + std::string(50, 'A'));
    char err[200];
    kLegacyPriceOrder(bad, catalog(), err, sizeof err);
    ZTH_EXPECT_EQ(std::strlen(err), std::size_t{63});
}

// ================================================ Clean: it is modern, not just working ========================
ZTH_TEST("clean", "no #define: constants are typed constexpr values") {
    const std::string code = code_of("orders/pricing.cpp");
    if (!::zth::find_word(code, "define").empty())
        ::zth::fail("orders/pricing.cpp still has a #define. Use 'constexpr double kTaxRate = 0.0825;' (in an unnamed namespace): it has a type, a scope, and the compiler checks it.");
    if (::zth::find_word(code, "constexpr").empty())
        ::zth::fail("There is no constexpr in orders/pricing.cpp. The named values (tax rate, bulk quantity, ...) should be constexpr constants.");
}

ZTH_TEST("clean", "no malloc, free or other C memory functions") {
    const std::string code = code_of("orders/pricing.cpp");
    for (const char* w : {"malloc", "calloc", "realloc", "free", "alloca"})
        if (!::zth::find_word(code, w).empty()) ::zth::fail(std::string("orders/pricing.cpp still calls ") + w + ". The message can be a std::string: it frees itself.");
}

ZTH_TEST("clean", "no C string functions: strcpy, strncpy, strcmp, strncmp, snprintf, sprintf, strcat") {
    const std::string code = code_of("orders/pricing.cpp");
    for (const char* w : {"strcpy", "strncpy", "strcat", "strncat", "strcmp", "strncmp", "sprintf", "snprintf", "strlen", "memcpy"})
        if (!::zth::find_word(code, w).empty())
            ::zth::fail(std::string("orders/pricing.cpp still uses ") + w + ". Use std::string and std::string_view (substr, compare, ==, +) instead.");
}

ZTH_TEST("clean", "NULL is nullptr, and there are no C-style casts") {
    const std::string code = code_of("orders/pricing.cpp");
    if (!::zth::find_word(code, "NULL").empty()) ::zth::fail("orders/pricing.cpp still uses NULL. Write nullptr: it has its own type and cannot be mistaken for the integer 0.");
    const std::string s = squeezed(code);
    for (const char* cast : {"(char*)", "(int)", "(double)", "(float)", "(long)", "(unsigned)", "(size_t)", "(std::size_t)", "(char*const)"})
        if (s.find(cast) != std::string::npos)
            ::zth::fail(std::string("orders/pricing.cpp has a C-style cast ") + cast + ". Use static_cast<...>(...) (or no cast at all): it says what kind of conversion you mean and is easy to search for.");
}

ZTH_TEST("clean", "no index loop over the lines, and no global character array") {
    const std::string s = squeezed(code_of("orders/pricing.cpp"));
    if (s.find("for(size_ti=") != std::string::npos || s.find("for(std::size_ti=") != std::string::npos || s.find("for(inti=") != std::string::npos)
        ::zth::fail("orders/pricing.cpp still loops with an index. 'for (const Line& l : o.lines)' says the same thing with nothing to get wrong.");
    if (s.find("staticcharg_") != std::string::npos || s.find("charg_last_error[") != std::string::npos)
        ::zth::fail("The last error is still a global character array. Hold it in a std::string.");
}

ZTH_TEST("clean", "no NOLINT: the findings are fixed, not hidden") {
    if (::zth::read_file("orders/pricing.cpp").find("NOLINT") != std::string::npos)
        ::zth::fail("orders/pricing.cpp has a NOLINT comment. Fix what clang-tidy found instead of hiding it.");
}
