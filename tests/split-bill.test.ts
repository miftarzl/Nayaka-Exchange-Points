import assert from "node:assert/strict";
import { calculateSplitBillShares } from "../apps/api/src/lib/split-bill";
import { parseReceiptText } from "../apps/web/src/lib/receipt-ocr";

const split = calculateSplitBillShares({
  participantIds: ["payer", "friend-a", "friend-b"],
  items: [
    { name: "Shared meal", amount: 50, consumerIds: ["payer"] },
    { name: "Shared meal", amount: 51, consumerIds: ["friend-a"] },
    { name: "Drink", amount: 50, consumerIds: ["friend-b"] },
  ],
  taxAmount: 15,
  serviceAmount: 5,
});

assert.equal(split.totalAmount, 171);
assert.deepEqual(
  split.shares.map((share) => share.totalAmount),
  [56, 58, 57]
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
assert.throws(() =>
  calculateSplitBillShares({
    participantIds: ["payer", "friend"],
    items: [{ name: "Invalid", amount: 100, consumerIds: ["payer", "friend"] }],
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

const receiptWithMetadata = parseReceiptText(
  [
    "JL. PANGRANGO No. 25",
    "Tlp 0251-8317700 Fax 8320701",
    "No. 21107/KSR/UTH/ 619",
    "X 1",
    "BARIS 7",
    "QTY 7",
    "Kopi Susu 25.000",
    "Subtotal 25.000",
    "TOTAL 25.000",
  ].join("\n")
);
assert.deepEqual(receiptWithMetadata.items, [
  { name: "Kopi Susu", amount: 25_000 },
]);
assert.equal(receiptWithMetadata.warnings.length, 0);

const receiptWithSplitRows = parseReceiptText(
  [
    "KLAPPERTAART CHEESE LARGE",
    "21.363.64",
    "× 1,00",
    "PCS=",
    "21.363,64",
    "CHOCO LOLLYPOP",
    "9.090,91",
    "×1,00",
    "PCS",
    "9.090,91",
    "KLAPPERTAART ICE CREAM",
    "49.090,91",
    "× 1,00",
    "PCS=",
    "49.090,91",
    "BOGOR FRESH DRINK",
    "20.000,00",
    "× 1.00",
    "PCS=",
    "20.000.00",
    "COOKIES & CREAM SHAKE",
    "27.727,27",
    "× 1.00",
    "PCS=",
    "27.727,27",
    "MILK SHAKE VANILA",
    "26.818.18",
    "x 1,00",
    "PCS =",
    "26.818,18",
    "MILK SHAKE",
    "STRAWBERRY",
    "26.818,18",
    "× 1,00",
    "PCS=",
    "26.818,18",
    "BARIS=7",
    ",OTY 7",
    "180.909.09",
    "Pajak",
    "18.090,91",
    "Total Akhir",
    "199.000,00",
    "Kartu Debit",
    "4",
    "199.000.00",
    "Kembali",
    "H",
    "0,00",
  ].join("\n")
);
assert.deepEqual(receiptWithSplitRows.items, [
  { name: "KLAPPERTAART CHEESE LARGE", amount: 21_364 },
  { name: "CHOCO LOLLYPOP", amount: 9_091 },
  { name: "KLAPPERTAART ICE CREAM", amount: 49_091 },
  { name: "BOGOR FRESH DRINK", amount: 20_000 },
  { name: "COOKIES & CREAM SHAKE", amount: 27_727 },
  { name: "MILK SHAKE VANILA", amount: 26_818 },
  { name: "MILK SHAKE STRAWBERRY", amount: 26_818 },
]);
assert.equal(receiptWithSplitRows.subtotalAmount, 180_909);
assert.equal(receiptWithSplitRows.taxAmount, 18_091);
assert.equal(receiptWithSplitRows.totalAmount, 199_000);
assert.equal(receiptWithSplitRows.warnings.length, 0);

const receiptWithMultipleUnits = parseReceiptText(
  [
    "Es Teh",
    "10.001",
    "× 3,00",
    "PCS=",
    "10.001",
    "Subtotal 10.001",
    "Pajak 1.001",
    "TOTAL 11.002",
  ].join("\n")
);
assert.deepEqual(
  receiptWithMultipleUnits.items.map((item) => item.amount),
  [3_334, 3_334, 3_333]
);
assert.deepEqual(
  receiptWithMultipleUnits.items.map((item) => [
    item.name,
    item.unitNumber,
    item.unitCount,
  ]),
  [
    ["Es Teh", 1, 3],
    ["Es Teh", 2, 3],
    ["Es Teh", 3, 3],
  ]
);
assert.equal(receiptWithMultipleUnits.warnings.length, 0);

const quantityBasedSplit = calculateSplitBillShares({
  participantIds: ["payer", "friend"],
  items: receiptWithMultipleUnits.items.map((item, index) => ({
    name: item.name,
    amount: item.amount,
    consumerIds: index < 2 ? ["payer"] : ["friend"],
  })),
  taxAmount: receiptWithMultipleUnits.taxAmount,
  serviceAmount: receiptWithMultipleUnits.serviceAmount,
});
assert.deepEqual(
  quantityBasedSplit.shares.map((share) => share.totalAmount),
  [7_335, 3_667]
);

console.log("Split bill calculation and receipt parsing assertions passed.");
