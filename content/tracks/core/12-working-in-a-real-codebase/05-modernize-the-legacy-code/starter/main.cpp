// A short tour of the orders service: three checkouts and an invoice.
#include <iostream>

#include "orders/receipt.hpp"
#include "orders/service.hpp"
#include "partners/partners.hpp"

int main() {
    const orders::Catalog catalog = orders::demo_catalog();
    orders::Inventory stock;
    stock.stock("PEN", 100);
    stock.stock("LAMP", 2);
    stock.stock("MUG", 12);
    orders::OrderService service(catalog, stock);

    std::cout << storefront_checkout(service, 1, "ana", {{"PEN", 3}, {"MUG", 1}}, "SAVE10") << "\n";
    std::cout << storefront_checkout(service, 2, "VIP-bo", {{"LAMP", 2}}, "") << "\n";
    std::cout << storefront_checkout(service, 3, "cy", {{"LAMP", 1}}, "") << "\n";  // the lamps are gone
    std::cout << storefront_checkout(service, 4, "di", {{"TEAPOT", 1}}, "") << "\n";

    const orders::Order order{5, "ana", {{"MUG", 10}, {"PEN", 1}}, "FREESHIP"};
    std::cout << "\n" << invoice_text(order, catalog);
}
