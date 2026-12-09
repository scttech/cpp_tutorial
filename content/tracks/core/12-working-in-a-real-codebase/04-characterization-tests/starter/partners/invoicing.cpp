// Owned by the Billing team.
#include "orders/pricing.hpp"
#include "orders/receipt.hpp"
#include "partners/partners.hpp"

double invoice_amount(const orders::Order& order, const orders::Catalog& catalog) {
    char err[64];
    double amount = orders::price_order(order, catalog, err, 64);
    return amount < 0 ? 0.0 : amount;
}

std::string invoice_text(const orders::Order& order, const orders::Catalog& catalog) {
    return "INVOICE\n" + orders::format_receipt(order, catalog);
}
