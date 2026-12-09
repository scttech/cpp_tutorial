#include <cmath>
#include <string>
#include <utility>
#include <vector>

#include "orders/inventory.hpp"
#include "orders/pricing.hpp"
#include "orders/receipt.hpp"
#include "orders/service.hpp"
#include "orders/types.hpp"
#include "partners/partners.hpp"
#include "zth_test.hpp"

using namespace orders;

namespace {

// The public function other teams call. If its signature changes, this line stops compiling: that is the point.
double (*const kLegacyPriceOrder)(const Order&, const Catalog&, char*, int) = &orders::price_order;
std::string (*const kLegacyReceipt)(const Order&, const Catalog&) = &orders::format_receipt;

const Catalog& catalog() {
    static const Catalog c = demo_catalog();
    return c;
}

// An order built the way every other team builds it: positionally, with the four original fields.
Order order(std::string customer, std::vector<Line> lines, std::string coupon = "") { return Order{1, std::move(customer), std::move(lines), std::move(coupon)}; }

double price(const Order& o) {
    char err[64];
    return kLegacyPriceOrder(o, catalog(), err, sizeof err);
}

long long cents(double dollars) { return std::llround(dollars * 100.0); }

// Written so that this file compiles before the field exists: the tests then fail with a message instead of a build error.
template <class T>
bool has_gift_wrap(const T&) {
    return requires(T t) { t.gift_wrap; };
}

template <class T>
void set_wrap(T& o) {
    if constexpr (requires { o.gift_wrap; }) {
        o.gift_wrap = true;
    } else {
        ::zth::fail("Order has no gift_wrap field yet. Add it to orders/types.hpp (ORD-318).");
    }
}

Order wrapped(Order o) {
    set_wrap(o);
    return o;
}

template <class T>
bool wrap_is_on(const T& o) {
    if constexpr (requires { o.gift_wrap; }) return o.gift_wrap;
    return false;
}

void expect_price(const Order& o, double dollars, const std::string& what) {
    const double got = price(o);
    if (cents(got) != cents(dollars)) ::zth::fail(what + ": priced " + std::to_string(got) + ", expected " + std::to_string(dollars) + ".");
}

}  // namespace

// ================================================ Works =======================================================
ZTH_TEST("works", "ORD-318: gift wrap adds $3.50 to the price") {
    expect_price(wrapped(order("ana", {{"PEN", 3}})), 8.89 + 3.50, "3 pens");
    expect_price(wrapped(order("ana", {{"LAMP", 2}})), 56.27 + 3.50, "2 lamps");
}

ZTH_TEST("works", "ORD-318: the receipt has a Gift wrap line after the items and before the total") {
    const std::string r = format_receipt(wrapped(order("ana", {{"PEN", 3}, {"NOTEBOOK", 1}})), catalog());
    const std::string line = "  Gift wrap           3.50\n";
    const auto at = r.find(line);
    if (at == std::string::npos) {
        ::zth::fail("The receipt has no line '" + line.substr(0, line.size() - 1) + "' (exact spacing matters). The receipt is:\n" + r);
        return;
    }
    if (r.find("Notebook") > at) ::zth::fail("The gift wrap line comes before the items; it belongs after them.\n" + r);
    if (r.find("  Total") < at) ::zth::fail("The gift wrap line comes after the total; it belongs before it.\n" + r);
}

ZTH_TEST("works", "Orders without gift wrap are priced and printed exactly as before") {
    expect_price(order("ana", {{"PEN", 3}}), 8.89, "3 pens");
    expect_price(order("ana", {{"PEN", 3}}, "SAVE10"), 8.50, "3 pens, SAVE10");
    expect_price(order("VIP-ana", {{"PEN", 3}}), 8.81, "3 pens, VIP");
    expect_price(order("ana", {{"MUG", 10}}), 92.46, "10 mugs (bulk)");
    expect_price(order("ana", {{"LAMP", 1}}, "FREESHIP"), 28.13, "lamp, free shipping");
    expect_price(order("ana", {{"CHAIR", 1}}), 97.41, "chair");
    const std::string r = format_receipt(order("ana", {{"PEN", 3}, {"NOTEBOOK", 2}}, "SAVE10"), catalog());
    ZTH_EXPECT_EQ(r, std::string("Order #1 for ana\n   3 x Pen            3.60\n   2 x Notebook       9.00\n  coupon SAVE10\n  Total             20.27\n"));
}

ZTH_TEST("works", "Storefront and Billing still compile, and give the same answers as before") {
    Inventory stock;
    stock.stock("PEN", 10);
    stock.stock("MUG", 3);
    OrderService service(catalog(), stock);
    ZTH_EXPECT_EQ(storefront_checkout(service, 1, "ana", {{"PEN", 3}, {"MUG", 1}}, "SAVE10"), std::string("OK 17.25"));
    ZTH_EXPECT_EQ(storefront_checkout(service, 2, "ana", {{"MUG", 5}}, ""), std::string("REJECTED: out of stock"));
    ZTH_EXPECT_EQ(storefront_checkout(service, 3, "VIP-bo", {{"MUG", 2}}, "SAVE5"), std::string("OK 21.76"));
    ZTH_EXPECT_EQ(storefront_checkout(service, 4, "ana", {{"TEAPOT", 1}}, ""), std::string("REJECTED: unknown sku: TEAPOT"));
    const Order o = order("ana", {{"PEN", 3}, {"NOTEBOOK", 2}}, "SAVE10");
    ZTH_EXPECT_EQ(cents(invoice_amount(o, catalog())), 2027LL);
    ZTH_EXPECT_EQ(invoice_text(o, catalog()), std::string("INVOICE\nOrder #1 for ana\n   3 x Pen            3.60\n   2 x Notebook       9.00\n  coupon SAVE10\n  Total             20.27\n"));
}

ZTH_TEST("works", "Order{id, customer, lines, coupon} still compiles, and gift wrap is off unless asked for") {
    const Order o{7, "ana", {{"PEN", 1}}, "SAVE5"};
    ZTH_EXPECT_TRUE(has_gift_wrap(o));
    ZTH_EXPECT_FALSE(wrap_is_on(o));
    const Order empty{};
    ZTH_EXPECT_FALSE(wrap_is_on(empty));
}

// ================================================ Robust ======================================================
ZTH_TEST("robust", "Gift wrap is not taxed and no coupon or VIP discount applies to it") {
    expect_price(wrapped(order("VIP-ana", {{"PEN", 3}}, "SAVE10")), 8.43 + 3.50, "SAVE10 and VIP");
    expect_price(wrapped(order("ana", {{"STICKER", 1}}, "SAVE5")), 4.99 + 3.50, "SAVE5 on a 0.99 item");
    expect_price(wrapped(order("ana", {{"MUG", 10}})), 92.46 + 3.50, "bulk discount");
}

ZTH_TEST("robust", "Gift wrap does not count toward free shipping (and does not take it away)") {
    expect_price(wrapped(order("ana", {{"MUG", 5}, {"NOTEBOOK", 1}})), 66.52 + 3.50, "49.45 of items: still pays shipping");
    expect_price(wrapped(order("ana", {{"LAMP", 1}, {"MUG", 3}})), 57.33 + 3.50, "over 50 in items: still ships free");
    expect_price(wrapped(order("ana", {{"LAMP", 1}}, "FREESHIP")), 28.13 + 3.50, "FREESHIP coupon");
}

ZTH_TEST("robust", "Gift wrap is per order, not per line or per item") {
    const Order many = order("ana", {{"PEN", 1}, {"NOTEBOOK", 2}, {"MUG", 1}, {"STICKER", 4}});
    const double base = price(many);
    expect_price(wrapped(many), base + 3.50, "four lines, one wrap");
}

ZTH_TEST("robust", "An empty order costs nothing, and an order that cannot be priced still cannot") {
    expect_price(wrapped(order("ana", {})), 0.0, "empty order with wrap");
    char err[64];
    ZTH_EXPECT_EQ(cents(kLegacyPriceOrder(wrapped(order("ana", {{"TEAPOT", 1}})), catalog(), err, sizeof err)), -100LL);
    ZTH_EXPECT_EQ(std::string(err), std::string("unknown sku: TEAPOT"));
    ZTH_EXPECT_EQ(cents(kLegacyPriceOrder(wrapped(order("ana", {{"PEN", 0}})), catalog(), err, sizeof err)), -100LL);
    ZTH_EXPECT_EQ(std::string(last_pricing_error()), std::string("bad quantity for PEN"));
}

ZTH_TEST("robust", "Other teams get the feature without changing anything: Billing and the order service see the wrap") {
    const Order o = wrapped(order("ana", {{"PEN", 3}, {"NOTEBOOK", 2}}, "SAVE10"));
    ZTH_EXPECT_EQ(cents(invoice_amount(o, catalog())), 2027LL + 350LL);
    ZTH_EXPECT_CONTAINS(invoice_text(o, catalog()), "  Gift wrap           3.50\n");
    Inventory stock;
    stock.stock("PEN", 5);
    stock.stock("NOTEBOOK", 5);
    OrderService service(catalog(), stock);
    const PlaceResult r = service.place(o);
    ZTH_EXPECT_TRUE(r.ok);
    ZTH_EXPECT_EQ(cents(r.total), 2027LL + 350LL);
    ZTH_EXPECT_EQ(stock.available("PEN"), 2);
}

// ================================================ Clean =======================================================
namespace {
std::string code_of(const char* file) { return ::zth::strip_comments_and_literals(::zth::read_file(file)); }
}  // namespace

ZTH_TEST("clean", "The new field has a default value, so code that forgets it gets 'no gift wrap'") {
    const std::string code = code_of("orders/types.hpp");
    const auto hits = ::zth::find_word(code, "gift_wrap");
    if (hits.empty()) {
        ::zth::fail("orders/types.hpp has no gift_wrap field.");
        return;
    }
    std::size_t p = hits.front() + std::string("gift_wrap").size();
    while (p < code.size() && (code[p] == ' ' || code[p] == '\t')) ++p;
    if (p >= code.size() || (code[p] != '=' && code[p] != '{'))
        ::zth::fail("gift_wrap has no default value. Without one, an Order built some other way than aggregate initialization holds a random bool. Write 'bool gift_wrap = false;'.");
}

ZTH_TEST("clean", "The fee is written once, as a named constant, not as a 3.50 in two places") {
    int literals = 0;
    for (const char* file : {"orders/types.hpp", "orders/pricing.hpp", "orders/pricing.cpp", "orders/receipt.cpp"}) {
        const std::string code = code_of(file);
        for (std::size_t p = code.find("3.5"); p != std::string::npos; p = code.find("3.5", p + 1)) {
            const bool digit_before = p > 0 && std::isdigit(static_cast<unsigned char>(code[p - 1]));
            const bool digit_after = p + 3 < code.size() && std::isdigit(static_cast<unsigned char>(code[p + 3])) && code[p + 3] != '0';
            if (!digit_before && !digit_after) ++literals;
        }
    }
    if (literals > 1) ::zth::fail("The fee 3.50 is written " + std::to_string(literals) + " times. Define it once (a constexpr constant both pricing and the receipt can see) so the next price change is one edit.");
}

ZTH_TEST("clean", "The function other teams call still has the signature they compile against") {
    char err[64];
    ZTH_EXPECT_EQ(cents(kLegacyPriceOrder(order("ana", {{"PEN", 3}}), catalog(), err, sizeof err)), 889LL);
    ZTH_EXPECT_EQ(kLegacyReceipt(order("ana", {}), catalog()).substr(0, 16), std::string("Order #1 for ana"));
}
