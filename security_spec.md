# Security Specification — HIÊN STUDIO E-Commerce

## 1. Data Invariants
1. **User Profile & PII Isolation (`/users/{userId}`)**: Contains customer email, phone, and address. Strictly readable and writable only by `request.auth.uid == userId` with verified email. Users cannot inject arbitrary fields or spoof `uid`.
2. **Cart Subcollection (`/users/{userId}/cart/{itemId}`)**: Master Gate verifies parent `/users/{userId}` exists OR `request.auth.uid == userId`. Quantity must be an integer `1..99`.
3. **Orders (`/orders/{orderId}`)**: Only the owning customer (`userId == request.auth.uid`) or bootstrapped admin can read/list orders. On creation, `status` must start at `'CONFIRMED'`, `totalAmount >= 0`, `items.size() >= 1 && items.size() <= 30`, and server timestamps (`request.time`) are mandatory. Customers may only transition `status` from `'CONFIRMED'` or `'PREPARING'` to `'CANCELLED'` when `paymentStatus != 'PAID'`. Customers may submit a single `afterSalesRequest` (`EXCHANGE` or `RETURN_REFUND`, `status: 'REQUESTED'`) only within 30 days of `createdAt` (`request.time <= existing().createdAt + duration.value(30, 'd')`).
4. **Reviews (`/reviews/{reviewId}`)**: Publicly readable (`productId`, `authorName`, `rating` 1..5, `title`, `comment`) without exposing PII. Only signed-in users with `email_verified == true` can create/update/delete their own review (`userId == request.auth.uid`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated Order Read**: `GET /orders/ord_1` without auth.
2. **Cross-User PII Theft**: `GET /users/victim_uid` as `attacker_uid`.
3. **Blanket Order Scraping**: `LIST /orders` without `userId == request.auth.uid` filter.
4. **Shadow Field Injection on Profile**: `CREATE /users/u1` with extra `isAdmin: true`.
5. **Identity Spoofing on Order**: `CREATE /orders/ord_2` with `userId: "other_user"`.
6. **Status Shortcutting on Order Create**: `CREATE /orders/ord_3` with `status: "DELIVERED"`.
7. **Price Tampering on Order Update**: `UPDATE /orders/ord_1` changing `totalAmount` from `2500000` to `0`.
8. **Terminal State Bypass**: `UPDATE /orders/ord_delivered` changing `status` from `DELIVERED` back to `CANCELLED`.
9. **Client Timestamp Forgery**: `CREATE /orders/ord_4` with arbitrary past `createdAt` instead of `request.time`.
10. **ID Poisoning**: `CREATE /orders/invalid$id!withspaces...` (>128 chars or illegal chars).
11. **Unbounded Array Exhaustion**: `CREATE /users/u1` with `wishlist` of 51 items (`> 50`).
12. **Review Rating / Ownership Spoof**: `UPDATE /reviews/rev_1` owned by `u1` while signed in as `u2`, or `rating: 99`.
