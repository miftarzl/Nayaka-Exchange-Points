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

const kedaiBeringinReceipt = parseReceiptText(
  [
    "KEDAI BERINGIN",
    "JL.IMAM BONJOL 114",
    "Tel 024-3541829",
    "09 Jul 2016",
    "Meja",
    "Rifkha",
    "3/4",
    "Slamet W",
    "No. Faktur NB1607090110",
    "1 Ayam Saus Mentega",
    "25,456",
    "1 Bebek Panggang 1 Prs",
    "25,910",
    "1 Bubur Ayam",
    "12,728",
    "1 Kuo Tiek",
    "13,637",
    "2 Liang Tea",
    "10,910",
    "1 Lumpia Goreng Kulit Tahu",
    "12,728",
    "1 Nasi Hainan Ayam Pgg",
    "21.365",
    "1 Nasi Hainan Bebek Pgg",
    "29,092",
    "1 Nasi Putih Polos",
    "3,637",
    "1 Teh Manis",
    "3.637",
    "1 Truly-J. Wortel",
    "10,455",
    "Sub Total:",
    "169,555",
    "PPN:",
    "16,956",
    "Rounding:",
    "11",
    "Grand Total :",
    "186,500",
    "DEBIT BCA",
    "186,500",
    "Kembali:",
    "0",
    "kirakirademikian.com",
  ].join("\n")
);
assert.deepEqual(
  kedaiBeringinReceipt.items.map((item) => item.name),
  [
    "Ayam Saus Mentega",
    "Bebek Panggang 1 Prs",
    "Bubur Ayam",
    "Kuo Tiek",
    "Liang Tea",
    "Liang Tea",
    "Lumpia Goreng Kulit Tahu",
    "Nasi Hainan Ayam Pgg",
    "Nasi Hainan Bebek Pgg",
    "Nasi Putih Polos",
    "Teh Manis",
    "Truly-J. Wortel",
  ]
);
assert.deepEqual(
  kedaiBeringinReceipt.items.map((item) => item.amount),
  [
    25_456, 25_910, 12_728, 13_637, 5_455, 5_455, 12_728, 21_365, 29_092,
    3_637, 3_637, 10_455,
  ]
);
assert.equal(kedaiBeringinReceipt.subtotalAmount, 169_555);
assert.equal(kedaiBeringinReceipt.taxAmount, 16_956);
assert.equal(kedaiBeringinReceipt.totalAmount, 186_500);
assert.deepEqual(kedaiBeringinReceipt.warnings, [
  "Pembulatan struk Rp11 belum dimasukkan. Sesuaikan pajak atau service agar totalnya cocok.",
]);

const sederhanaReceipt = parseReceiptText(
  [
    "RESTORAN",
    "SEDERHANA",
    "MASAKAN PADANG",
    "Restoran Sederhana Masakan Padang",
    "JI. Perserikatan No.24, Jakarta Timur",
    "T:(021)3518289",
    "PRINT BILL",
    "1 CASHIER",
    "4 Ita",
    "Print Cnt",
    ":",
    "1",
    "13 Jul 23 12:20:20",
    "Table: T1 / 1",
    "1",
    "Nasi Tunjang",
    "36.000",
    "1",
    "Nasi Ayam Bakar",
    "27.000",
    "1",
    "Nasi Ayam Gulai",
    "31.000",
    "1",
    "Nasi Rendang",
    "37.000",
    "1",
    "Nasi Cincang Sapi",
    "36.000",
    "2",
    "Kerupuk udang",
    "30.000",
    "1",
    "Sambal Kentang",
    "17.000",
    "6",
    "Kerupuk kulit",
    "40.000",
    "4",
    "Es teh manis",
    "20.000",
    "2",
    "Es teh tawar",
    "8.000",
    "2",
    "Nasi",
    "14.000",
    "Sub Total",
    "296.000",
    "PB1",
    "29.600",
    "Total:",
    "325.600",
    "Payment",
    "330.000",
    "CASH",
    "Change:",
    "4.400",
    "Thank You For Coming !!!",
  ].join("\n")
);
assert.equal(sederhanaReceipt.items.length, 22);
assert.deepEqual(
  sederhanaReceipt.items.reduce<Record<string, number>>((totals, item) => {
    totals[item.name] = (totals[item.name] ?? 0) + item.amount;
    return totals;
  }, {}),
  {
    "Nasi Tunjang": 36_000,
    "Nasi Ayam Bakar": 27_000,
    "Nasi Ayam Gulai": 31_000,
    "Nasi Rendang": 37_000,
    "Nasi Cincang Sapi": 36_000,
    "Kerupuk udang": 30_000,
    "Sambal Kentang": 17_000,
    "Kerupuk kulit": 40_000,
    "Es teh manis": 20_000,
    "Es teh tawar": 8_000,
    Nasi: 14_000,
  }
);
assert.equal(
  sederhanaReceipt.items.some((item) =>
    /alamat|perserikatan|jakarta|payment|cashier|jul|3518289/i.test(item.name)
  ),
  false
);
assert.equal(sederhanaReceipt.subtotalAmount, 296_000);
assert.equal(sederhanaReceipt.taxAmount, 29_600);
assert.equal(sederhanaReceipt.totalAmount, 325_600);
assert.deepEqual(sederhanaReceipt.warnings, []);

const salfordInvoice = parseReceiptText(
  [
    "INVOICE",
    "SALFORD & CO.",
    "Fashion Terlengkap",
    "5",
    "KEPADA:",
    "TANGGAL :",
    "Ketut Susilo",
    "Senin, 28 Maret 2022",
    "hello@reallygreatsite.com",
    "NO INVOICE :",
    "1 28/03/2022",
    "KETERANGAN",
    "HARGA",
    "JML",
    "TOTAL",
    "KAOS",
    "RP 100,000",
    "1",
    "RP 100,000",
    "JAKET",
    "RP 200,000",
    "1",
    "RP 200,000",
    "KAOS POLO",
    "RP 120,000",
    "1",
    "RP 120,000",
    "SEPATU",
    "RP 230,000",
    "1",
    "RP 230,000",
    "SEPATU",
    "RP 100,000",
    "1",
    "RP 100,000",
    "PEMBAYARAN:",
    "SUB TOTAL :",
    "RP 800,000",
    "Nama: Salford & Co.",
    "PAJAK:",
    "RP 80,000",
    "No Rek: +123-456-7890",
    "TOTAL:",
    "RP 880,000",
    "Payment",
    "330.000",
    "CASH",
    "Change:",
    "4.400",
    "Thank You For Coming !!!",
  ].join("\n")
);
assert.deepEqual(
  salfordInvoice.items,
  [
    { name: "KAOS", amount: 100_000 },
    { name: "JAKET", amount: 200_000 },
    { name: "KAOS POLO", amount: 120_000 },
    { name: "SEPATU", amount: 230_000 },
    { name: "SEPATU", amount: 100_000 },
  ]
);
assert.equal(salfordInvoice.subtotalAmount, 800_000);
assert.equal(salfordInvoice.taxAmount, 80_000);
assert.equal(salfordInvoice.totalAmount, 880_000);
assert.deepEqual(salfordInvoice.warnings, [
  "Subtotal OCR berbeda dari jumlah item; periksa kembali item.",
]);

const tabularInvoice = parseReceiptText(
  [
    "A",
    "B",
    "C",
    "D",
    "cara-excel.blogspot.com",
    "1",
    "2",
    "PT. Bintang Makmur",
    "3",
    "JL. Pajajaran No 200 Ujungberung Bandung",
    "4",
    "5",
    "INVOICE",
    "6",
    "NO: 4262782444",
    "7",
    "8",
    "9",
    "Customer:",
    "Tanggal:",
    "02-Dec-2010",
    "10",
    "Nama",
    "Delta Persada, Toko Buku",
    "11",
    "Alamat",
    "JI. Sukajadi No 23",
    "No Order:",
    "7347324",
    "12",
    "Kota",
    "Bandung",
    "13",
    "Telepon",
    "022-5472828",
    "14",
    "15",
    "Nama Barang",
    "Satuan",
    "Jumlah",
    "Harga",
    "Total",
    "16",
    "Ballpoint Big",
    "Lusin",
    "3",
    "36,000",
    "108,000",
    "17",
    "Ballpoint Big",
    "Lusin",
    "3",
    "36,000",
    "108,000",
    "18",
    "Pensil B",
    "Lusin",
    "4",
    "8,400",
    "33,600",
    "19",
    "Kertas A4",
    "Rim",
    "5",
    "55,000",
    "275,000",
    "20",
    "Ballpoint Pilot",
    "Lusin",
    "4",
    "24,000",
    "96,000",
    "21",
    "Binder Klip",
    "Box",
    "10",
    "100,000",
    "1,000,000",
    "22",
    "Cartridge BC-20 Canon",
    "Buah",
    "4",
    "200,000",
    "800,000",
    "23",
    "Buku Gambar",
    "Box",
    "1",
    "30,000",
    "30,000",
    "24",
    "Buku Tulis",
    "Box",
    "1",
    "34,500",
    "34,500",
    "25",
    "Buku Tulis",
    "Box",
    "1",
    "34,500",
    "34,500",
    "26",
    "27",
    "28",
    "Sub Total",
    "2,519,600",
    "29",
    "Discount",
    "250,000",
    "30",
    "Total",
    "2,269,600",
    "31",
    "32",
    "33",
    "34",
    "PT. Bintang Makmur",
    "35",
    "36",
    "37",
    "38",
    "39",
    "( Manager Penjualan )",
  ].join("\n")
);
assert.equal(tabularInvoice.items.length, 36);
assert.deepEqual(
  tabularInvoice.items.reduce<Record<string, number>>((totals, item) => {
    totals[item.name] = (totals[item.name] ?? 0) + item.amount;
    return totals;
  }, {}),
  {
    "Ballpoint Big (Lusin)": 194_568,
    "Pensil B (Lusin)": 30_264,
    "Kertas A4 (Rim)": 247_715,
    "Ballpoint Pilot (Lusin)": 86_476,
    "Binder Klip (Box)": 900_780,
    "Cartridge BC-20 Canon (Buah)": 720_620,
    "Buku Gambar (Box)": 27_023,
    "Buku Tulis (Box)": 62_154,
  }
);
assert.equal(
  tabularInvoice.items.some((item) =>
    /2010|pajajaran|discount|invoice|delta persada/i.test(item.name)
  ),
  false
);
assert.equal(tabularInvoice.subtotalAmount, 2_519_600);
assert.equal(tabularInvoice.totalAmount, 2_269_600);
assert.deepEqual(tabularInvoice.warnings, [
  "Diskon Rp250.000 sudah dibagi proporsional ke item.",
]);

const solariaReceipt = parseReceiptText(
  [
    "A39",
    "SOLARIA",
    "Date: 13 November 2022 10:26:06",
    "Receipt No.: 045RC2112022/01054",
    "Cashier: Ade Resti Nurlani",
    "No Customer: 1",
    "DINE IN",
    "Nasi + Ayam Katsu",
    "1",
    "34,546",
    "Teriyaki Saos",
    "Nasi Goreng",
    "1",
    "30,001",
    "Cookies n Cream Iced",
    "1",
    "23,637",
    "Blend",
    "Lychee Tea",
    "1",
    "13,637",
    "Bihun Goreng Ayam",
    "1",
    "36,365",
    "ITEMS: 5",
    "138,186",
    "Pb1 10%",
    "13,819",
    "Before Rounding",
    "152,005",
    "Rounding",
    "-5",
    "Total",
    "152,000",
    "Cash",
    "200,000",
    "Change",
    "48,000",
  ].join("\n")
);
assert.deepEqual(
  solariaReceipt.items.map((item) => item.name),
  [
    "Nasi + Ayam Katsu",
    "Teriyaki Saos Nasi Goreng",
    "Cookies n Cream Iced Blend",
    "Lychee Tea",
    "Bihun Goreng Ayam",
  ]
);
assert.deepEqual(
  solariaReceipt.items.map((item) => item.amount),
  [34_546, 30_001, 23_637, 13_637, 36_365]
);
assert.equal(solariaReceipt.subtotalAmount, 138_186);
assert.equal(solariaReceipt.taxAmount, 13_819);
assert.equal(solariaReceipt.totalAmount, 152_000);
assert.deepEqual(solariaReceipt.warnings, [
  "Pembulatan struk Rp5 belum dimasukkan. Sesuaikan pajak atau service agar totalnya cocok.",
]);

const holidaySurchargeReceipt = parseReceiptText(
  [
    "No Urut: 19",
    "No Meja:",
    "19",
    "Harga diskon",
    "19",
    "Bebek Bumbu",
    "57.000",
    "3 × (Rp, 23.00- 4.000)",
    "Nasi Putih",
    "15,000",
    "3 × Rp. 5.000",
    "Jeruk Hangat",
    "6.000",
    "1 × Rp. 6.000",
    "Jeruk Es",
    "6.000",
    "1 × Rp. 6.000",
    "Teh Tawar Hangat",
    "1.500",
    "1 x Rp. 1.500",
    "97.500",
    "Sub Total",
    "12.000",
    "Diskon item",
    "85.500",
    "Netto",
    "12.500",
    "Tuslah lebaran 15,00%",
    "98.000",
    "TOTAL",
    "100.000",
    "Bayar Tunai",
    "2.000",
    "Kembali",
  ].join("\n")
);
assert.deepEqual(
  holidaySurchargeReceipt.items.map((item) => item.name),
  [
    "Bebek Bumbu",
    "Bebek Bumbu",
    "Bebek Bumbu",
    "Nasi Putih",
    "Nasi Putih",
    "Nasi Putih",
    "Jeruk Hangat",
    "Jeruk Es",
    "Teh Tawar Hangat",
  ]
);
assert.deepEqual(
  holidaySurchargeReceipt.items.map((item) => item.amount),
  [19_000, 19_000, 19_000, 5_000, 5_000, 5_000, 6_000, 6_000, 1_500]
);
assert.equal(holidaySurchargeReceipt.subtotalAmount, 97_500);
assert.equal(holidaySurchargeReceipt.serviceAmount, 12_500);
assert.equal(holidaySurchargeReceipt.totalAmount, 98_000);
assert.deepEqual(holidaySurchargeReceipt.warnings, []);

const scannedBillReceipt = parseReceiptText(
  [
    "Contoh Bill",
    "Menara BCA",
    "SKYE",
    "56 F1oor",
    "Pax:3",
    "TABLE:S19",
    "Lintang",
    "OP:Lintang",
    "POS Title:ORDER3",
    "03/08/2015 12:42",
    "265.000",
    "Lamb Chops 4",
    "135.000",
    "Roasted Chicken",
    "155.000",
    "AI Tartufo 3",
    "45,000",
    "Lemongrass tea",
    "50.000",
    "Orange Jc",
    "95,000",
    "Evian Large",
    "745.000",
    "SUBTOTAL",
    "74,500",
    "Service",
    "81,950",
    "PB1",
    "901,450",
    "TOTAL",
    "Closed Bill",
    "03/08/2015 12:45",
    "PreSettlement Bill",
  ].join("\n")
);
assert.deepEqual(
  scannedBillReceipt.items.map((item) => [item.name, item.amount]),
  [
    ["Item dari struk (ubah nama)", 265_000],
    ["Lamb Chops", 135_000],
    ["Roasted Chicken", 155_000],
    ["AI Tartufo", 45_000],
    ["Lemongrass tea", 50_000],
    ["Orange Jc", 95_000],
    ["Evian Large", 745_000],
  ]
);
assert.equal(scannedBillReceipt.subtotalAmount, 74_500);
assert.equal(scannedBillReceipt.serviceAmount, 81_950);
assert.equal(scannedBillReceipt.taxAmount, 0);
assert.equal(scannedBillReceipt.totalAmount, 901_450);

console.log("Split bill calculation and receipt parsing assertions passed.");
