# ORD-318 Gift wrap

**Requested by:** Marketing · **Assigned to:** you · **Target:** next release

Customers want to have an order gift wrapped. Please add it to the orders library.

## What it should do

- An order can ask for gift wrap. The field is `gift_wrap` on `Order` (a `bool`; **off** unless asked for).
- Gift wrap costs **$3.50 per order**, not per item.
- It is **not taxed**, and **no discount applies to it**: not SAVE10, not SAVE5, not the VIP discount.
- It does **not count** toward the free-shipping threshold ($50.00): the free-shipping rule keeps looking only at the items after discounts.
- `price_order` includes it in the price it returns.
- The receipt gets a line for it, after the items and before the coupon and total, written exactly like this
  (the amount lines up with the item amounts above it):

  ```
    Gift wrap           3.50
  ```

- An order with no lines still costs 0.00, with or without gift wrap. An order that cannot be priced (unknown
  SKU, bad quantity) still cannot be priced.

## What must not change

- Orders **without** gift wrap must be priced, and their receipts printed, exactly as they are today.
- Storefront and Billing (`partners/`) call our library and are released on their own schedule. They must keep
  compiling **without any change on their side**, and keep giving the same answers.

## Notes from the last release

> The "express shipping" change added a parameter to `price_order`, and the Billing team's build broke on the
> morning of the release. Please don't repeat that.
