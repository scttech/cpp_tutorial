#include "orders/shipping.hpp"

namespace orders {

double shipping_cost(int weight_g) {
    if (weight_g <= 500) return 4.99;
    if (weight_g <= 2000) return 7.99;
    return 12.99;
}

}  // namespace orders
