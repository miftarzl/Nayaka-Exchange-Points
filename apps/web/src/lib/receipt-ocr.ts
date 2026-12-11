export interface ReceiptItem {
  name: string;
  amount: number;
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

  let amountText = last[0].replace(/[^\d.,]/g, "");
  if (/[,.]\d{2}$/.test(amountText)) amountText = amountText.slice(0, -3);
  const digits = amountText.replace(/\D/g, "");
  const amount = Number(digits);
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  return { amount, index: last.index };
}

function normalizeLabel(line: string): string {
  return line
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseReceiptText(text: string): ParsedReceipt {
  const items: ReceiptItem[] = [];
  const warnings: string[] = [];
  let taxAmount = 0;
  let serviceAmount = 0;
  let subtotalAmount: number | null = null;
  let totalAmount: number | null = null;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+/g, " ").trim();
    if (!line) continue;

    const normalized = normalizeLabel(line);
    const parsedAmount = extractLastAmount(line);
    if (!parsedAmount) continue;

    if (/\b(ppn|pajak|tax|vat)\b/.test(normalized)) {
      taxAmount += parsedAmount.amount;
      continue;
    }
    if (/\b(service|layanan|svc|jasa)\b/.test(normalized)) {
      serviceAmount += parsedAmount.amount;
      continue;
    }
    if (/\b(sub\s*total|subtotal)\b/.test(normalized)) {
      subtotalAmount = parsedAmount.amount;
      continue;
    }
    if (
      /\b(grand\s*total|total\s*bayar|total\s*due|amount\s*due|total)\b/.test(
        normalized
      )
    ) {
      totalAmount = parsedAmount.amount;
      continue;
    }
    if (/\b(discount|diskon|promo|kembalian|change|cash|tunai)\b/.test(normalized)) {
      continue;
    }

    const name = line
      .slice(0, parsedAmount.index)
      .replace(/[^\p{L}\p{N}\s&.'()/-]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!name || !/\p{L}/u.test(name)) continue;
    items.push({ name, amount: parsedAmount.amount });
  }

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
