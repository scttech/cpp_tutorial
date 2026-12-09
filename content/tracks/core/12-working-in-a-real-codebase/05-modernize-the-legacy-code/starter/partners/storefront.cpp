// Owned by the Storefront team.
#include <cstdio>

#include "partners/partners.hpp"

std::string storefront_checkout(orders::OrderService& service, int id, const std::string& customer,
                                const std::vector<std::pair<std::string, int>>& cart, const std::string& coupon) {
    std::vector<orders::Line> lines;
    for (const auto& item : cart) lines.push_back(orders::Line{item.first, item.second});
    orders::Order order{id, customer, lines, coupon};
    orders::PlaceResult r = service.place(order);
    if (!r.ok) return "REJECTED: " + r.message;
    char buf[32];
    snprintf(buf, sizeof buf, "OK %.2f", r.total);
    return buf;
}
