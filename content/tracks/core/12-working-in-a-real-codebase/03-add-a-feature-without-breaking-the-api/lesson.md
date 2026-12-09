# Add a feature without breaking the API

> **Ticket ORD-318: gift wrap.** Marketing wants it, the change is small, and you have the whole orders library to put it in. The catch is that this library is used by other teams. Their code is in `partners/`, you cannot edit it, and last release a signature change broke Billing's build on the morning of the release. Read `FEATURE.md` first.

You are working in **orders**, the order-processing library behind a web shop. It prices orders, checks stock and prints receipts. You may edit `orders/types.hpp`, `orders/pricing.hpp`, `orders/pricing.cpp` and `orders/receipt.cpp`. The `partners/` folder is code from the Storefront and Billing teams.

## 1. Who depends on you?

Before you change anything that other people use, find out *what* they use. Use **Search** (Ctrl+Shift+F) on the names you might touch:

| Search for | Finds |
|---|---|
| `price_order` | the definition, the declaration, `OrderService::place`, `format_receipt`, **and** both partner files |
| `Order{` | every place an `Order` is built by listing its fields in order (`storefront.cpp`, `main.cpp`) |

Those two partner files are the real "users" of your API. Look at how they call it:

```cpp
orders::Order order{id, customer, lines, coupon};            // storefront.cpp
double amount = orders::price_order(order, catalog, err, 64); // invoicing.cpp
```

That is the **contract**: an `Order` that is built from four values in this order, and a function that takes these four arguments. Everything in this lesson follows from not breaking it.

## 2. Adding is safe, changing is not

A change to a library is **source compatible** if every program that compiled before still compiles, with the same meaning. Some changes that look harmless are not:

| Change | Does `partners/` still compile? |
|---|---|
| Add a **field at the end** of `Order`, with a default value | Yes. `Order{id, customer, lines, coupon}` leaves the new field at its default |
| Add a field **in the middle** | **No.** `lines` is now matched with the new `bool`, so the positional initializer no longer matches the fields |
| Add a field at the end **without** a default | It compiles (omitted fields are zero-initialized), but `Order o;` anywhere else leaves it uninitialized |
| Add a **parameter** to `price_order` | **No**, unless it has a default. And then it is still a *different function*: code that took its address, or was compiled earlier and is linked later, no longer matches |
| Add an **overload** (a second `price_order`) | Yes, but now `&price_order` is ambiguous, and you have two functions to keep in step |

The ticket's wording gives the safe design away: *a field on `Order`, off unless asked for*. Put it last, give it a default:

```cpp
struct Order {
    int id;
    std::string customer;
    std::vector<Line> lines;
    std::string coupon;
    bool gift_wrap = false;   // new: always last, always with a default
};
```

`price_order` already receives the whole `Order`, so it can read `o.gift_wrap` and needs no new parameter. The receipt gets the order too.

**Compatibility has a second half: behaviour.** Compiling is not enough. Billing's invoices must come out the same for orders that don't ask for gift wrap. The ticket says so: "priced and printed exactly as they are today". The hidden tests check old orders against numbers recorded from the current code.

## 3. Read the rules in the ticket, one by one

A feature is its rules. Make a list and check each one off:

- $3.50 **per order**: once, not per line, not per item.
- **Not taxed**: so it is added *after* the tax is computed.
- **No discounts**: not SAVE10, not SAVE5, not VIP. Same reason.
- **Not counted** toward free shipping: the free-shipping test must not see it.
- An empty order is still 0.00; an order that can't be priced still can't.
- The receipt line goes in a given place, with the amount lined up.

Look at the end of `price_order`: the tax, the shipping and the total are all computed from `net`, the items after discounts. Gift wrap touches none of those until the very last addition. That is why the change is one line there.

## 4. Name the number once

Pricing needs the fee and so does the receipt. Typing `3.50` in both files works until the fee becomes $4.00 and someone changes only one. Give it a name in a place both files can see (`orders/types.hpp` is natural: it is next to the field it belongs to):

```cpp
inline constexpr double kGiftWrapFee = 3.50;   // dollars per order (ORD-318)
```

`inline constexpr` in a header means one constant for the whole program. A plain `const double` would too (`const` implies internal linkage), and a `#define` would work, but it has no scope and no type.

## 5. Test around the change

The hidden tests try the rules above and one more thing, the function pointer:

```cpp
double (*legacy)(const Order&, const Catalog&, char*, int) = &orders::price_order;
```

If `price_order` no longer has exactly that signature, this line stops compiling. Compiled code from other teams is tied to the function's exact signature in the same way.

## Your task

- **Works:** gift wrap adds $3.50, the receipt has its line, **old orders are priced and printed exactly as before**, and the partner code still compiles and answers the same.
- **Robust:** the rules in section 3 (untaxed, undiscounted, not part of free shipping, once per order, empty and invalid orders) and the feature reaching Billing and the order service without them changing.
- **Clean:** the field has a default value, the fee is written once, and the public signatures are intact.
