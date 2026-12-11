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

function extractLastAmount(line: string): { amount: number; index: number } | null {
  const amounts = [...line.matchAll(/(?:rp\s*)?\d[\d.,\s]*/gi)];
  const last = amounts[amounts.length - 1];
  if (!last || last.index === undefined) return null;
  if (line.slice(last.index + last[0].length).trimStart().startsWith("%")) {
    return null;
  }

  const amountText = last[0].replace(/[^\d.,]/g, "");
  const decimal = amountText.match(/[,.](\d{2})$/);
  const integerText = decimal ? amountText.slice(0, -3) : amountText;
  const integerDigits = integerText.replace(/\D/g, "");
  const amount =
    Number(integerDigits) + (decimal ? Number(decimal[1]) / 100 : 0);
  const roundedAmount = Math.round(amount);
  if (!Number.isSafeInteger(roundedAmount) || roundedAmount <= 0) return null;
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
  return /^baris(?:\b|\d)/.test(trimLeadingPunctuation(normalizedLine));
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
    /^(?:jl(?:\.|\b)|jalan\b|jln(?:\.|\b)|alamat\b|tel(?:p|\b)|tlp(?:\.|\b)|telepon\b|telephone\b|phone\b|fax\b|faks\b|hp\b|no(?:\.|\b)|nomor\b|invoice\b|faktur\b|nota\b|struk\b|receipt\b|kasir\b|cashier\b|tanggal\b|date\b|waktu\b|time\b|customer\b|pelanggan\b|member\b|npwp\b|sales\b|pel(?:\.|\b)|kartu\b|kembali\b|change\b|cash\b|tunai\b|review\b)/.test(
      line
    ) ||
    /^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/.test(line) ||
    /^\d{1,2}:\d{2}(?::\d{2})?$/.test(line)
  );
}

function getItemName(line: string, amountIndex?: number): string {
  const label = amountIndex === undefined ? line : line.slice(0, amountIndex);
  return label
    .replace(/^\s*rp\b\s*/i, "")
    .replace(/[^\p{L}\p{N}\s&.'()/-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseReceiptText(text: string): ParsedReceipt {
  const maxExpandedQuantity = 50;
  const items: ReceiptItem[] = [];
  const warnings: string[] = [];
  let taxAmount = 0;
  let serviceAmount = 0;
  let subtotalAmount: number | null = null;
  let totalAmount: number | null = null;
  let activeItem: { name: string; amounts: number[]; quantity: number } | null =
    null;
  let pendingSummary: "tax" | "service" | "subtotal" | "total" | null = null;
  let pendingSubtotal = false;

  function flushActiveItem() {
    if (activeItem && activeItem.amounts.length > 0) {
      const amount = activeItem.amounts[activeItem.amounts.length - 1];
      const quantity = activeItem.quantity;
      if (quantity > maxExpandedQuantity || quantity > amount) {
        items.push({ name: activeItem.name, amount });
        warnings.push(
          `Qty ${quantity} untuk "${activeItem.name}" tidak bisa dipisah otomatis; periksa item ini.`
        );
      } else {
        const baseAmount = Math.floor(amount / quantity);
        const remainder = amount % quantity;
        for (let unitIndex = 0; unitIndex < quantity; unitIndex += 1) {
          items.push({
            name: activeItem.name,
            amount: baseAmount + (unitIndex < remainder ? 1 : 0),
            ...(quantity > 1
              ? { unitNumber: unitIndex + 1, unitCount: quantity }
              : {}),
          });
        }
      }
    }
    activeItem = null;
  }

  function applySummary(
    kind: "tax" | "service" | "subtotal" | "total",
    amount: number
  ) {
    if (kind === "tax") taxAmount += amount;
    else if (kind === "service") serviceAmount += amount;
    else if (kind === "subtotal") subtotalAmount = amount;
    else totalAmount = amount;
  }

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+/g, " ").trim();
    if (!line) continue;

    const normalized = normalizeLabel(line);
    const parsedAmount = extractLastAmount(line);

    if (isItemCountLine(normalized)) {
      flushActiveItem();
      pendingSummary = null;
      pendingSubtotal = true;
      continue;
    }
    if (isItemDetailLine(normalized)) {
      const quantity = parseItemQuantity(normalized);
      if (activeItem && quantity !== null) {
        const detailLine = normalized.replace(/^[\s=,:;]+/, "");
        const isMultiplicationLine = /^[x×]/.test(detailLine);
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
      continue;
    }

    const summaryKind = /\b(ppn|pajak|tax|vat)\b/.test(normalized)
      ? "tax"
      : /\b(service|layanan|svc|jasa)\b/.test(normalized)
        ? "service"
        : /\b(sub\s*total|subtotal)\b/.test(normalized)
          ? "subtotal"
          : /\b(grand\s*total|total\s*bayar|total\s*due|amount\s*due|total)\b/.test(
                normalized
              )
            ? "total"
            : null;

    if (summaryKind) {
      flushActiveItem();
      pendingSubtotal = false;
      if (parsedAmount) {
        applySummary(summaryKind, parsedAmount.amount);
        pendingSummary = null;
      } else {
        pendingSummary = summaryKind;
      }
      continue;
    }

    if (/\b(discount|diskon|promo|kembalian|change|cash|tunai)\b/.test(normalized)) {
      flushActiveItem();
      pendingSummary = null;
      pendingSubtotal = false;
      continue;
    }

    const name = getItemName(line, parsedAmount?.index);
    if (parsedAmount && !name && pendingSubtotal) {
      subtotalAmount = parsedAmount.amount;
      pendingSubtotal = false;
      continue;
    }
    if (parsedAmount && !name && pendingSummary) {
      applySummary(pendingSummary, parsedAmount.amount);
      pendingSummary = null;
      continue;
    }
    if (parsedAmount && name.length >= 2 && /\p{L}/u.test(name)) {
      flushActiveItem();
      activeItem = {
        name,
        amounts: [parsedAmount.amount],
        quantity: 1,
      };
      pendingSummary = null;
      pendingSubtotal = false;
      continue;
    }
    if (parsedAmount && activeItem) {
      activeItem.amounts.push(parsedAmount.amount);
      pendingSummary = null;
      pendingSubtotal = false;
      continue;
    }
    if (!parsedAmount && name.length >= 2 && /\p{L}/u.test(name)) {
      pendingSummary = null;
      pendingSubtotal = false;
      if (activeItem && activeItem.amounts.length === 0) {
        activeItem.name = `${activeItem.name} ${name}`;
      } else {
        flushActiveItem();
        activeItem = { name, amounts: [], quantity: 1 };
      }
    }
  }
  flushActiveItem();

  if (items.length === 0) {
    const fallbackAmount =
      subtotalAmount ??
      (totalAmount !== null
        ? totalAmount - taxAmount - serviceAmount
        : null);
    if (fallbackAmount !== null && fallbackAmount > 0) {
      items.push({ name: "Item dari struk (ubah nama)", amount: fallbackAmount });
      warnings.push("Item tidak terbaca, periksa dan ubah item hasil scan.");
    } else {
      warnings.push("Item struk belum terbaca. Tambahkan item secara manual.");
    }
  } else if (
    subtotalAmount !== null &&
    items.reduce((sum, item) => sum + item.amount, 0) !== subtotalAmount
  ) {
    warnings.push("Subtotal OCR berbeda dari jumlah item; periksa kembali item.");
  }

  if (
    totalAmount !== null &&
    subtotalAmount !== null &&
    subtotalAmount + taxAmount + serviceAmount !== totalAmount
  ) {
    warnings.push("Total OCR berbeda dari subtotal, pajak, dan service.");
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
