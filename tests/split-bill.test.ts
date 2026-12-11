import assert from "node:assert/strict";
import { calculateSplitBillShares } from "../apps/api/src/lib/split-bill";
import { parseReceiptText } from "../apps/web/src/lib/receipt-ocr";

const split = calculateSplitBillShares({
  participantIds: ["payer", "friend-a", "friend-b"],
  items: [
    { name: "Shared meal", amount: 101, consumerIds: ["payer", "friend-a"] },
    { name: "Drink", amount: 50, consumerIds: ["friend-b"] },
  ],
  taxAmount: 15,
  serviceAmount: 5,
});

assert.equal(split.totalAmount, 171);
assert.deepEqual(
  split.shares.map((share) => share.totalAmount),
  [58, 57, 56]
);
assert.equal(
  split.shares.reduce((sum, share) => sum + share.totalAmount, 0),
  split.totalAmount
);
assert.throws(() =>
  calculateSplitBillShares({
    participantIds: ["payer"],
    items: [{ name: "Invalid", amount: 100, consumerIds: ["payer", "payer"] }],
    taxAmount: 0,
    serviceAmount: 0,
  })
);

const receipt = parseReceiptText(
  [
    "Nasi Goreng 20.000",
    "Es Teh 10.000",
    "Subtotal 30.000",
    "Pajak 3.000",
    "Service 2.000",
    "TOTAL 35.000",
  ].join("\n")
);

assert.deepEqual(receipt.items, [
  { name: "Nasi Goreng", amount: 20_000 },
  { name: "Es Teh", amount: 10_000 },
]);
assert.equal(receipt.taxAmount, 3_000);
assert.equal(receipt.serviceAmount, 2_000);
assert.equal(receipt.warnings.length, 0);

const multipleFees = parseReceiptText(
  "Item 10.000\nPajak daerah 500\nPPN 1.000\nService 750"
);
assert.equal(multipleFees.taxAmount, 1_500);
assert.equal(multipleFees.serviceAmount, 750);

const formattedReceipt = parseReceiptText(
  "Coffee Rp 20.000,00\nPPN 11%\nService 5%\nTOTAL Rp 20.000,00"
);
assert.deepEqual(formattedReceipt.items, [
  { name: "Coffee", amount: 20_000 },
]);
assert.equal(formattedReceipt.taxAmount, 0);
assert.equal(formattedReceipt.serviceAmount, 0);

console.log("Split bill calculation and receipt parsing assertions passed.");
