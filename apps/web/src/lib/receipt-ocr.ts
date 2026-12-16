export interface ReceiptItem {
  name: string;
  amount: number;
  unitNumber?: number;
  unitCount?: number;
}

export interface ParsedReceipt {
  items: ReceiptItem[];
  taxAmount: number;
  serviceAmount: number;
  subtotalAmount: number | null;
  totalAmount: number | null;
  warnings: string[];
}

interface TabularReceiptItems {
  items: ReceiptItem[];
  summaryStart: number;
}

type ReceiptSummaryKind =
  | "tax"
  | "service"
  | "subtotal"
  | "net"
  | "total";

const MAX_EXPANDED_QUANTITY = 50;

function extractLastAmount(line: string): { amount: number; index: number } | null {
  const amounts = [...line.matchAll(/(?:rp\s*)?\d[\d.,\s]*/gi)];
  const last = amounts[amounts.length - 1];
  if (!last || last.index === undefined) return null;
  if (
    /^(?:%|prs?\b|porsi\b|pcs?\b|unit\b|buah\b)/i.test(
      line.slice(last.index + last[0].length).trimStart()
    )
  ) {
    return null;
  }

  const amountText = last[0].replace(/[^\d.,]/g, "");
  const decimal = amountText.match(/[,.](\d{2})$/);
  const integerText = decimal ? amountText.slice(0, -3) : amountText;
  const integerDigits = integerText.replace(/\D/g, "");
  const amount =
    Number(integerDigits) + (decimal ? Number(decimal[1]) / 100 : 0);
  const roundedAmount = Math.round(amount);
  if (!Number.isSafeInteger(roundedAmount) || roundedAmount < 100) return null;
  return { amount: roundedAmount, index: last.index };
}

function normalizeLabel(line: string): string {
  return line
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function trimLeadingPunctuation(line: string): string {
  return line.replace(/^[^\p{L}\p{N}]+/u, "");
}

function isItemCountLine(normalizedLine: string): boolean {
  return /^(?:baris|items?)\s*(?:[:=]\s*)?\d*$/.test(
    trimLeadingPunctuation(normalizedLine)
  );
}

function isItemDetailLine(normalizedLine: string): boolean {
  const line = normalizedLine.replace(/^[\s=,:;]+/, "");
  return /^(?:(?:qty|oty|0ty)(?:\b|\d)|quantity\b|x\s*\d|×\s*\d|pcs?\b|unit\b|buah\b|\d+(?:[.,]\d+)?\s*(?:pcs?\b|unit\b|buah\b)|\d+(?:[.,]\d+)?\s*[x×])/.test(line);
}

function parseItemQuantity(normalizedLine: string): number | null {
  const line = normalizedLine.replace(/^[\s=,:;]+/, "");
  const match = line.match(
    /^(?:qty|oty|0ty|quantity)\s*[=:]?\s*(\d+(?:[.,]\d+)?)$|^[x×]\s*(\d+(?:[.,]\d+)?)$|^(\d+(?:[.,]\d+)?)\s*(?:pcs?\b|unit\b|buah\b|[x×])/
  );
  const quantityText = match?.slice(1).find(Boolean);
  if (!quantityText) return null;

  const quantity = Number(quantityText.replace(",", "."));
  return Number.isSafeInteger(quantity) && quantity > 0 ? quantity : null;
}

function isReceiptMetadata(normalizedLine: string): boolean {
  const line = trimLeadingPunctuation(normalizedLine);
  return (
    /^(?:j[il1]l?(?:\.|\b)|jalan\b|alamat\b|tel(?:p|\b)|tlp(?:\.|\b)|telepon\b|telephone\b|phone\b|fax\b|faks\b|hp\b|no(?:\.|\b)|nomor\b|invoice\b|faktur\b|nota\b|struk\b|receipt\b|kasir\b|cashier\b|print\b|tanggal\b|date\b|waktu\b|time\b|customer\b|pelanggan\b|member\b|npwp\b|sales\b|pel(?:\.|\b)|meja\b|table\b|dine(?:\s*[- ]?\s*in)\b|pax\b|op\b|pos(?:\s+title)?\b|closed\s+bill\b|pre\s*settlement\b|floor\b|debit\b|payment\b|kartu\b|kembali\b|change\b|cash\b|tunai\b|review\b)/.test(
      line
    ) ||
    /^t\s*[:.]?\s*\(?\d{2,}/.test(line) ||
    /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/.test(line) ||
    /^\d{1,2}[-\s](?:jan|feb|mar|apr|may|mei|jun|jul|aug|agu|sep|oct|okt|nov|dec|des)[-\s]\d{2,4}$/i.test(
      line
    ) ||
    /^\d{1,3}\s+\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/.test(line) ||
    /^(?:(?:senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu)[,\s]+)?\d{1,2}\s+(?:jan(?:uari)?|feb(?:ruari)?|mar(?:et)?|apr(?:il)?|mei|jun(?:i)?|jul(?:i)?|agu(?:stus)?|sep(?:tember)?|okt(?:ober)?|nov(?:ember)?|des(?:ember)?)\s+\d{2,4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/i.test(
      line
    ) ||
    /^\d{1,2}:\d{2}(?::\d{2})?$/.test(line)
  );
}

function getReceiptSummaryKind(
  normalizedLine: string
): ReceiptSummaryKind | null {
  if (/\b(ppn|pb1|pajak|tax\d*|vat)\b/.test(normalizedLine)) return "tax";
  if (/\b(service|layanan|svc|jasa|tuslah|surcharge)\b/.test(normalizedLine)) {
    return "service";
  }
  if (/\bnetto\b/.test(normalizedLine)) return "net";
  if (/\b(sub\s*total|subtotal)\b/.test(normalizedLine)) return "subtotal";
  if (
    /\b(grand\s*total|total\s*bayar|total\s*due|amount\s*due|total)\b/.test(
      normalizedLine
    )
  ) {
    return "total";
  }
  return null;
}

function isReceiptSummaryLabel(normalizedLine: string): boolean {
  return (
    getReceiptSummaryKind(normalizedLine) !== null ||
    /\b(discount|diskon|promo)\b/.test(normalizedLine)
  );
}

function getLeadingItemQuantity(line: string): {
  quantity: number;
  name: string;
} | null {
  const match = line.match(/^(\d{1,2})\s+([\p{L}].*)$/u);
  if (!match) return null;

  const quantity = Number(match[1]);
  if (!Number.isSafeInteger(quantity) || quantity <= 0) return null;
  return { quantity, name: match[2].trim() };
}

function isStandaloneAmountLine(line: string): boolean {
  const amountText = line.replace(/^rp\s*/i, "");
  return isStandaloneNumberLine(amountText) && amountText.replace(/\D/g, "").length >= 3;
}

function isStandaloneNumberLine(line: string): boolean {
  const amountText = line.replace(/^rp\s*/i, "");
  return /^\d[\d.,]*$/.test(amountText);
}

function isStandaloneSignedNumberLine(line: string): boolean {
  const amountText = line.replace(/^rp\s*/i, "");
  return /^[+-]?\s*\d[\d.,]*$/.test(amountText);
}

function isReceiptUnit(line: string): boolean {
  return /^(?:lusin|rim|box|buah|pcs?|unit|pak|pack|set|lembar|roll|rol|kg|gram|meter|botol|toples)$/i.test(
    normalizeLabel(line).replace(/[.:]/g, "")
  );
}

function expandReceiptItem(
  name: string,
  amount: number,
  quantity: number,
  warnings: string[]
): ReceiptItem[] {
  if (quantity > MAX_EXPANDED_QUANTITY || quantity > amount) {
    warnings.push(
      `Qty ${quantity} untuk "${name}" tidak bisa dipisah otomatis; periksa item ini.`
    );
    return [{ name, amount }];
  }

  const baseAmount = Math.floor(amount / quantity);
  const remainder = amount % quantity;
  return Array.from({ length: quantity }, (_, unitIndex) => ({
    name,
    amount: baseAmount + (unitIndex < remainder ? 1 : 0),
    ...(quantity > 1
      ? { unitNumber: unitIndex + 1, unitCount: quantity }
      : {}),
  }));
}

function parseTabularReceiptItems(
  lines: string[],
  warnings: string[]
): TabularReceiptItems | null {
  const headerIndex = lines.findIndex((line) =>
    /^(?:nama barang|keterangan)\b/i.test(normalizeLabel(line))
  );
  if (headerIndex < 0) return null;

  const headerEnd = lines.findIndex(
    (line, index) =>
      index > headerIndex && /^total\s*:?$/i.test(normalizeLabel(line))
  );
  if (headerEnd < 0) return null;

  const summaryStart = lines.findIndex(
    (line, index) =>
      index > headerEnd && /\bsub\s*total\b|\bsubtotal\b/i.test(normalizeLabel(line))
  );
  if (summaryStart < 0) return null;

  const items: ReceiptItem[] = [];
  let index = headerEnd + 1;
  while (index < summaryStart) {
    if (!/^\d{1,3}$/.test(lines[index])) {
      index += 1;
      continue;
    }

    const name = lines[index + 1]?.trim();
    const unitLine = lines[index + 2]?.trim() ?? "";
    const hasUnit = isReceiptUnit(unitLine);
    const quantityIndex = index + (hasUnit ? 3 : 2);
    const quantityText = lines[quantityIndex]?.trim();
    const unitPrice = extractLastAmount(lines[quantityIndex + 1] ?? "");
    const lineTotal = extractLastAmount(lines[quantityIndex + 2] ?? "");
    const quantity = Number(quantityText);
    if (
      !name ||
      !/\p{L}/u.test(name) ||
      !/^\d{1,2}$/.test(quantityText ?? "") ||
      !Number.isSafeInteger(quantity) ||
      quantity <= 0 ||
      !unitPrice ||
      !lineTotal
    ) {
      index += 1;
      continue;
    }

    const itemName = hasUnit ? `${name} (${unitLine})` : name;
    items.push(
      ...expandReceiptItem(itemName, lineTotal.amount, quantity, warnings)
    );
    index = quantityIndex + 3;
  }

  return items.length > 0 ? { items, summaryStart } : null;
}

function applyReceiptDiscount(
  items: ReceiptItem[],
  discountAmount: number
): boolean {
  const subtotal = items.reduce((sum, item) => sum + item.amount, 0);
  if (
    discountAmount <= 0 ||
    !Number.isSafeInteger(subtotal) ||
    discountAmount >= subtotal
  ) {
    return false;
  }

  const weightTotal = BigInt(subtotal);
  const allocations = items.map((item, index) => {
    const numerator = BigInt(discountAmount) * BigInt(item.amount);
    return {
      index,
      amount: Number(numerator / weightTotal),
      remainder: numerator % weightTotal,
    };
  });
  const allocated = allocations.reduce((sum, allocation) => sum + allocation.amount, 0);
  const remainderOrder = [...allocations].sort((a, b) => {
    if (a.remainder !== b.remainder) return a.remainder > b.remainder ? -1 : 1;
    return a.index - b.index;
  });
  for (let index = 0; index < discountAmount - allocated; index += 1) {
    remainderOrder[index].amount += 1;
  }

  if (
    allocations.some(
      (allocation) => allocation.amount >= items[allocation.index].amount
    )
  ) {
    return false;
  }

  for (const allocation of allocations) {
    items[allocation.index].amount -= allocation.amount;
  }
  return true;
}

function getItemName(line: string, amountIndex?: number): string {
  const label = amountIndex === undefined ? line : line.slice(0, amountIndex);
  return label
    .replace(/^\s*rp\b\s*/i, "")
    .replace(/\s+\d{1,2}\s*$/u, "")
    .replace(/[^\p{L}\p{N}\s&.'()+/-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseReceiptText(text: string): ParsedReceipt {
  const warnings: string[] = [];
  const lines = text.split(/\r?\n/).map((line) => line.replace(/\s+/g, " ").trim());
  const tabularItems = parseTabularReceiptItems(lines, warnings);
  const items: ReceiptItem[] = tabularItems?.items ?? [];
  let taxAmount = 0;
  let serviceAmount = 0;
  let subtotalAmount: number | null = null;
  let totalAmount: number | null = null;
  let discountAmount = 0;
  let netAmount: number | null = null;
  let activeItem: { name: string; amounts: number[]; quantity: number } | null =
    null;
  let pendingSummary: ReceiptSummaryKind | null = null;
  let pendingSubtotal = false;
  let pendingDiscount = false;
  let roundingAmount = 0;
  let pendingRounding = false;
  let pendingQuantity: number | null = null;
  let pendingLeadingSummaryAmount: number | null = null;
  let pendingHeaderValue = false;
  let pendingStandaloneItemAmount: number | null = null;

  function flushActiveItem() {
    if (activeItem && activeItem.amounts.length > 0) {
      const amount = activeItem.amounts[activeItem.amounts.length - 1];
      items.push(
        ...expandReceiptItem(
          activeItem.name,
          amount,
          activeItem.quantity,
          warnings
        )
      );
    }
    activeItem = null;
  }

  function applySummary(
    kind: ReceiptSummaryKind,
    amount: number
  ) {
    if (kind === "tax") taxAmount += amount;
    else if (kind === "service") serviceAmount += amount;
    else if (kind === "subtotal") subtotalAmount = amount;
    else if (kind === "net") netAmount = amount;
    else totalAmount = amount;
  }

  for (const [lineIndex, line] of lines.entries()) {
    if (tabularItems && lineIndex < tabularItems.summaryStart) continue;
    if (!line) continue;

    const normalized = normalizeLabel(line);
    const parsedAmount = extractLastAmount(line);

    if (pendingHeaderValue) {
      pendingHeaderValue = false;
      if (isStandaloneNumberLine(line)) continue;
    }

    const nextNormalized = normalizeLabel(lines[lineIndex + 1] ?? "");
    if (
      parsedAmount &&
      isStandaloneAmountLine(line) &&
      pendingSummary !== null &&
      /\b(?:grand\s+total|total)\b/.test(nextNormalized) &&
      (pendingSummary !== "tax" ||
        (subtotalAmount !== null && parsedAmount.amount > subtotalAmount))
    ) {
      applySummary("total", parsedAmount.amount);
      pendingSummary = null;
      pendingLeadingSummaryAmount = null;
      continue;
    }

    if (
      parsedAmount &&
      isStandaloneAmountLine(line) &&
      pendingSummary === null &&
      !pendingSubtotal &&
      !pendingDiscount &&
      !pendingRounding &&
      !pendingHeaderValue &&
      activeItem === null &&
      pendingStandaloneItemAmount === null &&
      !isReceiptSummaryLabel(nextNormalized)
    ) {
      pendingStandaloneItemAmount = parsedAmount.amount;
      continue;
    }

    if (
      parsedAmount &&
      isStandaloneAmountLine(line) &&
      !pendingSubtotal &&
      pendingSummary === null &&
      (!activeItem || activeItem.amounts.length > 0) &&
      isReceiptSummaryLabel(nextNormalized)
    ) {
      flushActiveItem();
      pendingLeadingSummaryAmount = parsedAmount.amount;
      continue;
    }

    if (isItemCountLine(normalized)) {
      flushActiveItem();
      pendingSummary = null;
      pendingSubtotal = true;
      pendingQuantity = null;
      continue;
    }
    if (isItemDetailLine(normalized)) {
      const quantity = parseItemQuantity(normalized);
      if (activeItem && quantity !== null) {
        const detailLine = normalized.replace(/^[\s=,:;]+/, "");
        const isMultiplicationLine =
          /^[x×]/.test(detailLine) ||
          /^\d+(?:[.,]\d+)?\s*[x×]/.test(detailLine);
        if (isMultiplicationLine || activeItem.amounts.length === 0) {
          activeItem.quantity = quantity;
        }
      }
      if (
        activeItem &&
        parsedAmount &&
        /^(?:pcs?\b|unit\b|buah\b)/.test(trimLeadingPunctuation(normalized))
      ) {
        activeItem.amounts.push(parsedAmount.amount);
      }
      continue;
    }
    if (isReceiptMetadata(normalized)) {
      flushActiveItem();
      pendingSummary = null;
      pendingSubtotal = false;
      pendingQuantity = null;
      continue;
    }

    if (normalized === "harga diskon" && !parsedAmount) {
      flushActiveItem();
      pendingDiscount = false;
      pendingHeaderValue = true;
      pendingQuantity = null;
      continue;
    }

    if (/\bbefore\s+round(?:ing)?\b/.test(normalized)) {
      flushActiveItem();
      pendingRounding = false;
      pendingSummary = null;
      pendingSubtotal = false;
      pendingQuantity = null;
      continue;
    }

    if (/\bround(?:ing)?\b/.test(normalized)) {
      flushActiveItem();
      roundingAmount = parsedAmount?.amount ?? 0;
      pendingRounding = !parsedAmount;
      pendingSummary = null;
      pendingSubtotal = false;
      pendingQuantity = null;
      continue;
    }

    if (/\b(discount|diskon|promo)\b/.test(normalized)) {
      flushActiveItem();
      const summaryAmount = parsedAmount?.amount ?? pendingLeadingSummaryAmount;
      if (summaryAmount !== null && summaryAmount !== undefined) {
        discountAmount += summaryAmount;
        pendingDiscount = false;
      } else {
        pendingDiscount = true;
      }
      pendingLeadingSummaryAmount = null;
      pendingSummary = null;
      pendingSubtotal = false;
      pendingQuantity = null;
      continue;
    }

    const summaryKind = getReceiptSummaryKind(normalized);

    if (summaryKind) {
      flushActiveItem();
      pendingSubtotal = false;
      pendingRounding = false;
      pendingDiscount = false;
      pendingQuantity = null;
      const summaryAmount =
        summaryKind === "tax" && normalized === "pb1"
          ? null
          : parsedAmount?.amount ?? pendingLeadingSummaryAmount;
      if (summaryAmount !== null && summaryAmount !== undefined) {
        applySummary(summaryKind, summaryAmount);
        pendingSummary = null;
      } else {
        pendingSummary = summaryKind;
      }
      pendingLeadingSummaryAmount = null;
      continue;
    }

    if (/\b(discount|diskon|promo|kembalian|change|cash|tunai)\b/.test(normalized)) {
      flushActiveItem();
      pendingSummary = null;
      pendingSubtotal = false;
      pendingQuantity = null;
      continue;
    }

    if (pendingDiscount && parsedAmount && isStandaloneNumberLine(line)) {
      discountAmount += parsedAmount.amount;
      pendingDiscount = false;
      continue;
    }

    if (
      pendingRounding &&
      parsedAmount &&
      isStandaloneSignedNumberLine(line)
    ) {
      roundingAmount = parsedAmount.amount;
      pendingRounding = false;
      continue;
    }

    const quantityOnly = line.match(/^(\d{1,2})$/);
    if (quantityOnly) {
      const quantity = Number(quantityOnly[1]);
      if (quantity > 0 && quantity <= MAX_EXPANDED_QUANTITY) {
        if (activeItem) {
          activeItem.quantity = quantity;
        } else {
          pendingQuantity = quantity;
        }
        continue;
      }
    }

    const leadingItem = getLeadingItemQuantity(line);
    const amountIsLeadingQuantity =
      leadingItem !== null && parsedAmount?.index === 0;
    const itemAmount = amountIsLeadingQuantity ? null : parsedAmount;
    const name = getItemName(line, itemAmount?.index);
    const assignedQuantity =
      leadingItem?.quantity ?? pendingQuantity ?? 1;
    const itemName = leadingItem
      ? name.replace(/^\d{1,2}\s+/, "")
      : name;

    const nextLine = lines[lineIndex + 1] ?? "";
    const nextAmount = extractLastAmount(nextLine);
    const nextName = getItemName(nextLine, nextAmount?.index);
    if (
      activeItem &&
      activeItem.amounts.length > 0 &&
      !parsedAmount &&
      itemName.length >= 2 &&
      !itemName.includes(" ") &&
      !nextAmount &&
      nextName.length >= 2 &&
      /\p{L}/u.test(nextName) &&
      !/\b(?:sub\s*total|subtotal|total|tax|pajak|ppn|pb1|service|discount|diskon|promo|payment|cash|change)\b/.test(
        normalizeLabel(nextName)
      )
    ) {
      activeItem.name = `${activeItem.name} ${itemName}`;
      continue;
    }

    if (itemAmount && !itemName && pendingSubtotal) {
      subtotalAmount = itemAmount.amount;
      pendingSubtotal = false;
      continue;
    }
    if (itemAmount && !itemName && pendingSummary) {
      applySummary(pendingSummary, itemAmount.amount);
      pendingSummary = null;
      continue;
    }
    if (
      (leadingItem || pendingQuantity !== null) &&
      itemName.length >= 2 &&
      /\p{L}/u.test(itemName)
    ) {
      if (pendingStandaloneItemAmount !== null) {
        items.push({
          name: "Item dari struk (ubah nama)",
          amount: pendingStandaloneItemAmount,
        });
        warnings.push("Ada nominal struk tanpa nama item; tambahkan nama item.");
        pendingStandaloneItemAmount = null;
      }
      flushActiveItem();
      activeItem = {
        name: itemName,
        amounts: itemAmount ? [itemAmount.amount] : [],
        quantity: assignedQuantity,
      };
      pendingQuantity = null;
      pendingSummary = null;
      pendingSubtotal = false;
      continue;
    }
    if (itemAmount && itemName.length >= 2 && /\p{L}/u.test(itemName)) {
      if (pendingStandaloneItemAmount !== null) {
        items.push({
          name: "Item dari struk (ubah nama)",
          amount: pendingStandaloneItemAmount,
        });
        warnings.push("Ada nominal struk tanpa nama item; tambahkan nama item.");
        pendingStandaloneItemAmount = null;
      }
      flushActiveItem();
      activeItem = {
        name: itemName,
        amounts: [itemAmount.amount],
        quantity: 1,
      };
      pendingSummary = null;
      pendingSubtotal = false;
      continue;
    }
    if (
      parsedAmount &&
      activeItem &&
      isStandaloneAmountLine(line) &&
      !amountIsLeadingQuantity
    ) {
      activeItem.amounts.push(parsedAmount.amount);
      pendingSummary = null;
      pendingSubtotal = false;
      continue;
    }
    if (!parsedAmount && itemName.length >= 2 && /\p{L}/u.test(itemName)) {
      pendingSummary = null;
      pendingSubtotal = false;
      if (activeItem && activeItem.amounts.length === 0) {
        activeItem.name = `${activeItem.name} ${itemName}`;
      } else {
        flushActiveItem();
        activeItem = { name: itemName, amounts: [], quantity: 1 };
      }
    }
  }
  flushActiveItem();

  if (items.length === 0) {
    const fallbackAmount =
      subtotalAmount ??
      netAmount ??
      (totalAmount !== null
        ? totalAmount - taxAmount - serviceAmount
        : null);
    if (fallbackAmount !== null && fallbackAmount > 0) {
      items.push({ name: "Item dari struk (ubah nama)", amount: fallbackAmount });
      warnings.push("Item tidak terbaca, periksa dan ubah item hasil scan.");
    } else {
      warnings.push("Item struk belum terbaca. Tambahkan item secara manual.");
    }
  }

  const itemSubtotalBeforeDiscount = items.reduce(
    (sum, item) => sum + item.amount,
    0
  );
  const discountAlreadyReflected =
    discountAmount > 0 &&
    (netAmount === itemSubtotalBeforeDiscount ||
      (subtotalAmount !== null &&
        itemSubtotalBeforeDiscount + discountAmount === subtotalAmount));
  let discountApplied = false;
  if (discountAmount > 0) {
    discountApplied =
      !discountAlreadyReflected && applyReceiptDiscount(items, discountAmount);
    if (discountApplied) {
      warnings.push(
        `Diskon Rp${discountAmount.toLocaleString("id-ID")} sudah dibagi proporsional ke item.`
      );
    } else if (!discountAlreadyReflected) {
      warnings.push("Diskon OCR tidak dapat dibagi ke item; periksa kembali struk.");
    }
  }

  const discountAccountedFor = discountApplied || discountAlreadyReflected;
  const expectedSubtotal =
    subtotalAmount === null
      ? netAmount
      : subtotalAmount - (discountAccountedFor ? discountAmount : 0);
  if (
    netAmount !== null &&
    expectedSubtotal !== null &&
    netAmount !== expectedSubtotal
  ) {
    warnings.push("Netto OCR berbeda dari subtotal setelah diskon; periksa struk.");
  }
  if (
    items.length > 0 &&
    expectedSubtotal !== null &&
    items.reduce((sum, item) => sum + item.amount, 0) !== expectedSubtotal
  ) {
    warnings.push("Subtotal OCR berbeda dari jumlah item; periksa kembali item.");
  }

  if (
    totalAmount !== null &&
    expectedSubtotal !== null &&
    expectedSubtotal + taxAmount + serviceAmount !== totalAmount
  ) {
    const difference =
      totalAmount - (expectedSubtotal + taxAmount + serviceAmount);
    if (roundingAmount > 0 && Math.abs(difference) === roundingAmount) {
      warnings.push(
        `Pembulatan struk Rp${Math.abs(difference).toLocaleString("id-ID")} belum dimasukkan. Sesuaikan pajak atau service agar totalnya cocok.`
      );
    } else {
      warnings.push("Total OCR berbeda dari subtotal, pajak, dan service.");
    }
  }

  return {
    items,
    taxAmount,
    serviceAmount,
    subtotalAmount,
    totalAmount,
    warnings,
  };
}
