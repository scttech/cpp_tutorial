#pragma once
// Code that other teams wrote against the orders library. Their repositories are not yours to change:
// if your change stops this code compiling, or changes what it prints, you broke them.

#include <string>
#include <utility>
#include <vector>

#include "orders/catalog.hpp"
#include "orders/service.hpp"
#include "orders/types.hpp"

// Storefront team: the website's checkout button. Returns "OK 12.34" or "REJECTED: <why>".
std::string storefront_checkout(orders::OrderService& service, int id, const std::string& customer,
                                const std::vector<std::pair<std::string, int>>& cart, const std::string& coupon);

// Billing team: what the customer is invoiced.
double invoice_amount(const orders::Order& order, const orders::Catalog& catalog);
std::string invoice_text(const orders::Order& order, const orders::Catalog& catalog);
