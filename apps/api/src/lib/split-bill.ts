import type { SplitBillLineItem } from "../db/schema";

export interface SplitBillShare {
  userId: string;
  itemSubtotal: number;
  taxAmount: number;
  serviceAmount: number;
  totalAmount: number;
}

export interface SplitBillCalculation {
  subtotal: number;
  taxAmount: number;
  serviceAmount: number;
  totalAmount: number;
  shares: SplitBillShare[];
}

function isValidAmount(amount: number, allowZero = false): boolean {
  return (
    Number.isSafeInteger(amount) &&
    (allowZero ? amount >= 0 : amount > 0)
  );
}

function allocateProportionally(
  amount: number,
  weights: Map<string, number>,
  participantOrder: string[],
  tieOffset: number
): Map<string, number> {
  const allocations = new Map(participantOrder.map((id) => [id, 0]));
  const eligible = participantOrder.filter((id) => (weights.get(id) ?? 0) > 0);
  if (amount === 0 || eligible.length === 0) return allocations;

  const totalWeight = eligible.reduce(
    (sum, id) => sum + BigInt(weights.get(id) ?? 0),
    0n
  );
  const remainders = eligible.map((id, index) => {
    const numerator = BigInt(amount) * BigInt(weights.get(id) ?? 0);
    const base = numerator / totalWeight;
    allocations.set(id, Number(base));
    return {
      id,
      remainder: numerator % totalWeight,
      tieRank: (index - tieOffset + eligible.length) % eligible.length,
    };
  });

  const assigned = [...allocations.values()].reduce((sum, value) => sum + value, 0);
  const remaining = amount - assigned;
  remainders.sort((a, b) => {
    if (a.remainder !== b.remainder) return a.remainder > b.remainder ? -1 : 1;
    return a.tieRank - b.tieRank;
  });

  for (let index = 0; index < remaining; index += 1) {
    const id = remainders[index].id;
    allocations.set(id, (allocations.get(id) ?? 0) + 1);
  }
  return allocations;
}

export function calculateSplitBillShares(params: {
  participantIds: string[];
  items: SplitBillLineItem[];
  taxAmount: number;
  serviceAmount: number;
}): SplitBillCalculation {
  const { participantIds, items, taxAmount, serviceAmount } = params;
  const participantOrder = [...new Set(participantIds)];
  if (participantOrder.length !== participantIds.length || participantOrder.length === 0) {
    throw new Error("Peserta tagihan tidak valid");
  }
  if (items.length === 0) throw new Error("Tagihan harus memiliki item");
  if (!isValidAmount(taxAmount, true) || !isValidAmount(serviceAmount, true)) {
    throw new Error("Nominal pajak atau service tidak valid");
  }

  const itemSubtotals = new Map(participantOrder.map((id) => [id, 0]));
  let subtotal = 0;

  items.forEach((item, index) => {
    if (!isValidAmount(item.amount)) {
      throw new Error("Nominal item harus berupa bilangan bulat positif");
    }

    const consumers = new Set(item.consumerIds);
    if (
      consumers.size !== 1 ||
      consumers.size !== item.consumerIds.length ||
      [...consumers].some((id) => !itemSubtotals.has(id))
    ) {
      throw new Error("Setiap item harus memiliki tepat satu peserta yang valid");
    }

    const orderedConsumers = participantOrder.filter((id) => consumers.has(id));
    const baseShare = Math.floor(item.amount / orderedConsumers.length);
    const remainder = item.amount % orderedConsumers.length;
    const firstRemainderIndex = index % orderedConsumers.length;

    orderedConsumers.forEach((id, consumerIndex) => {
      const remainderRank =
        (consumerIndex - firstRemainderIndex + orderedConsumers.length) %
        orderedConsumers.length;
      const share = baseShare + (remainderRank < remainder ? 1 : 0);
      itemSubtotals.set(id, (itemSubtotals.get(id) ?? 0) + share);
    });

    subtotal += item.amount;
    if (!Number.isSafeInteger(subtotal)) {
      throw new Error("Total tagihan terlalu besar");
    }
  });

  const totalAmount = subtotal + taxAmount + serviceAmount;
  if (!Number.isSafeInteger(totalAmount)) {
    throw new Error("Total tagihan terlalu besar");
  }

  const taxShares = allocateProportionally(
    taxAmount,
    itemSubtotals,
    participantOrder,
    0
  );
  const serviceShares = allocateProportionally(
    serviceAmount,
    itemSubtotals,
    participantOrder,
    1
  );

  const shares = participantOrder.map((userId) => {
    const itemSubtotal = itemSubtotals.get(userId) ?? 0;
    const shareTax = taxShares.get(userId) ?? 0;
    const shareService = serviceShares.get(userId) ?? 0;
    return {
      userId,
      itemSubtotal,
      taxAmount: shareTax,
      serviceAmount: shareService,
      totalAmount: itemSubtotal + shareTax + shareService,
    };
  });

  return {
    subtotal,
    taxAmount,
    serviceAmount,
    totalAmount,
    shares,
  };
}
