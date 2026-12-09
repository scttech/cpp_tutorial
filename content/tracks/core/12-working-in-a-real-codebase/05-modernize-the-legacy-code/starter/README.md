# orders

The order-processing library behind our web shop. It prices an order (bulk and coupon discounts, tax,
shipping), checks stock, and prints receipts. Several other teams build on it.

## Layout

| Path | What lives there |
| --- | --- |
| `orders/types.hpp` | `Order` and `Line`: what a customer wants to buy. |
| `orders/catalog.hpp` | `Catalog`: the products we sell, with price (in cents) and weight. |
| `orders/pricing.*` | `price_order()`: the price of an order. The oldest code here; see the notes below. |
| `orders/shipping.*` | Shipping cost by weight. |
| `orders/inventory.hpp` | `Inventory`: stock per SKU, reserved all-or-nothing. |
| `orders/service.*` | `OrderService::place()`: price, check stock, accept or reject. |
| `orders/receipt.*` | `format_receipt()`: the text printed for the customer. |
| `partners/` | Code owned by **other teams** (Storefront, Billing) that calls this library. Not ours to edit. |
| `main.cpp` | A short demo. |

## Rules of the house

- **Other teams depend on our public functions and types.** `Order` is built with `Order{id, customer, lines, coupon}`
  all over the company, and `price_order(order, catalog, error, size)` is called from at least two repositories we
  cannot see. Adding is fine. Changing or removing breaks them.
- Money inside `Catalog` is in cents; `price_order` answers in dollars (a `double` rounded to cents).
- A new rule needs a test.

## Notes on `pricing.cpp`

Written in 2009, by someone who has since left. It works, and nobody dares to touch it. Its behaviour is now pinned down by a test suite (the previous lesson), so
the team has agreed to modernize it. The ticket is `MODERNIZE.md`.
