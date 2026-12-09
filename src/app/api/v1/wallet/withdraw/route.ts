import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq, and, sql } from "drizzle-orm";
import { db } from "@/db";
import { users, bankAccounts, wallets, withdrawals, walletTransactions } from "@/db/schema";
import {
  calculateWithdrawalBreakdown,
  isAccountNameMatched,
} from "@/lib/security";

const withdrawSchema = z.object({
  user_id: z.string().uuid(),
  bank_account_id: z.string().uuid(),
  amount: z.number().int().positive(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = withdrawSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const { user_id, bank_account_id, amount } = parsed.data;

  let breakdown;
  try {
    breakdown = calculateWithdrawalBreakdown(amount);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Nominal tidak valid" },
      { status: 400 }
    );
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, user_id))
    .limit(1);
  if (!user || !user.isActive) {
    return NextResponse.json({ error: "User tidak ditemukan" }, { status: 404 });
  }

  const [bank] = await db
    .select()
    .from(bankAccounts)
    .where(
      and(eq(bankAccounts.id, bank_account_id), eq(bankAccounts.userId, user_id))
    )
    .limit(1);
  if (!bank) {
    return NextResponse.json(
      { error: "Rekening bank tidak ditemukan" },
      { status: 404 }
    );
  }

  if (!isAccountNameMatched(user.fullName, bank.accountHolderName)) {
    return NextResponse.json(
      {
        error:
          "Nama pemilik rekening tujuan harus sesuai dengan nama akun Nayaka Anda.",
      },
      { status: 403 }
    );
  }

  const result = await db.transaction(async (tx) => {
    const lockedWallets = await tx.execute(
      sql`SELECT id, balance FROM wallets WHERE user_id = ${user_id} FOR UPDATE`
    );
    const wallet = lockedWallets[0] as { id: string; balance: number } | undefined;
    if (!wallet || Number(wallet.balance) < breakdown.amount) {
      return { error: "Saldo wallet tidak mencukupi", status: 400 as const };
    }

    const balanceBefore = Number(wallet.balance);
    const balanceAfter = balanceBefore - breakdown.amount;

    await tx
      .update(wallets)
      .set({ balance: balanceAfter, updatedAt: new Date() })
      .where(eq(wallets.id, wallet.id));

    const [wd] = await tx
      .insert(withdrawals)
      .values({
        userId: user_id,
        bankAccountId: bank.id,
        amount: breakdown.amount,
        serviceFee: breakdown.serviceFee,
        transferFee: breakdown.transferFee,
        netAmount: breakdown.netAmount,
        status: "PENDING",
      })
      .returning();

    await tx.insert(walletTransactions).values({
      walletId: wallet.id,
      type: "WITHDRAWAL_HOLD",
      amount: -breakdown.amount,
      balanceBefore,
      balanceAfter,
      referenceId: wd.id,
    });

    return { withdrawal: wd, balanceAfter, status: 201 as const };
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json(
    {
      withdrawal: result.withdrawal,
      balance_after: result.balanceAfter,
    },
    { status: 201 }
  );
}
