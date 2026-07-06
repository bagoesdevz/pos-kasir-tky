# Security Spec for POS App

## 1. Data Invariants
- All collections (`global_products`, `store_products`, `shifts`, `transactions`, `transaction_items`) except `global_products` must belong to a user.
- A user can only read, create, update, or delete data that has a `userId` matching their authenticated `uid`.
- Global products can be read by anyone authenticated, but never written by standard users.
- Updates to store products must strictly adhere to allowed fields.

## 2. The "Dirty Dozen" Payloads
(1) Create store_product with wrong userId.
(2) Read store_product belonging to another user.
(3) Update store_product belonging to another user.
(4) Delete store_product belonging to another user.
(5) Update store_product injecting a shadow field `isAdmin: true`.
(6) Create transaction with `userId` of another user.
(7) Update transaction (which should be immutable after creation).
(8) Create global_product as standard user.
(9) Update global_product as standard user.
(10) Inject 1MB string into product name.
(11) Send invalid type for `purchase_price` (string instead of number).
(12) Read shifts belonging to another user.

## 3. Test Runner
We will generate tests to verify these constraints.
