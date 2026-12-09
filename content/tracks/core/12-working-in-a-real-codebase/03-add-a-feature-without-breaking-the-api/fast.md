# Fast path: extending a library other people use

- **Find the callers first** (search for the function and for brace-initialization of the type). Their code is the contract; here that is `Order{id, customer, lines, coupon}` and `price_order(order, catalog, err, size)`.
- **Add, don't change.** A new aggregate member goes **last**, with a **default member initializer** (`bool gift_wrap = false;`): positional initializers keep compiling, and `Order o;` stays safe. A member in the middle breaks every positional initializer.
- **A defaulted parameter is a new signature**, not a compatible change: callers compile, but the mangled name, function pointers and any already-compiled code no longer match. Prefer a field on a type that is already passed, or an overload (and mind that `&f` becomes ambiguous).
- **Behaviour is part of the API:** old inputs must give the old outputs. Pin them with tests recorded from the current code before you change it.
- **Implement each rule of the ticket separately** (untaxed, undiscounted, once per order, not part of the free-shipping test) and test the neighbours: coupons, VIP, bulk, free shipping, empty and invalid orders.
- **One named `inline constexpr` constant** for the fee, in a header both users include.
