import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  generateVoucherCode,
  verifyHmacSignature,
  calculateWithdrawalBreakdown,
  isAccountNameMatched,
} from "../apps/api/src/lib/security";
import { hasPermission } from "../apps/api/src/lib/rbac";

// 1. Voucher code format
const code = generateVoucherCode("NYK");
assert.match(code, /^NYK-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);

// 2. HMAC signature verification
const secret = "test-secret";
const ts = String(Math.floor(Date.now() / 1000));
const body = JSON.stringify({ amount: 50000 });
const sig = crypto
  .createHmac("sha256", secret)
  .update(`${ts}.${body}`)
  .digest("hex");
assert.equal(verifyHmacSignature({ secret, timestamp: ts, rawBody: body, signature: sig }), true);
assert.equal(verifyHmacSignature({ secret, timestamp: ts, rawBody: body, signature: "bad" }), false);
const emptyBodySig = crypto
  .createHmac("sha256", secret)
  .update(`${ts}.`)
  .digest("hex");
assert.equal(
  verifyHmacSignature({ secret, timestamp: ts, rawBody: "", signature: emptyBodySig }),
  true
);

// 3. Withdrawal fee breakdown (min 50k, 5% service fee, 2500 BI-FAST)
assert.throws(() => calculateWithdrawalBreakdown(49_999));
const wd = calculateWithdrawalBreakdown(100_000);
assert.equal(wd.serviceFee, 5_000);
assert.equal(wd.transferFee, 2_500);
assert.equal(wd.netAmount, 92_500);

// 4. Bank account name matching
assert.equal(isAccountNameMatched("Budi  Santoso", "budi santoso"), true);
assert.equal(isAccountNameMatched("Budi Santoso", "Andi Wijaya"), false);

// 5. RBAC boundaries
assert.equal(hasPermission("ADMIN", "superadmin:admins_create"), false);
assert.equal(hasPermission("SUPERADMIN", "superadmin:admins_create"), true);
assert.equal(hasPermission("PARTNER", "admin:withdrawals_process"), false);
assert.equal(hasPermission("USER", "voucher:claim"), true);

console.log("All core security & RBAC assertions passed.");
