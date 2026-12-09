import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import { eq, and, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  vouchers,
  wallets,
  walletTransactions,
  bankAccounts,
  withdrawals,
  users,
} from "@/db/schema";
import { getUserFromSessionToken, SESSION_COOKIE } from "@/lib/auth";
import {
  calculateWithdrawalBreakdown,
  isAccountNameMatched,
} from "@/lib/security";

export const walletRoutes = new Hono();

// Wajib login untuk semua endpoint wallet (klaim poin & pencairan)
walletRoutes.use("/*", async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE);
  const user = await getUserFromSessionToken(token);
  if (!user || user.role !== "USER") {
    return c.json({ error: "Unauthorized: silakan login terlebih dahulu" }, 401);
  }
  c.set("user" as never, user as never);
  await next();
});

const claimSchema = z.object({
  code: z.string().min(8).max(32),
});

walletRoutes.post("/claim", async (c) => {
  const user = c.get("user" as never) as { id: string };
  const body = await c.req.json().catch(() => null);
  const parsed = claimSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Kode voucher tidak valid" }, 400);
  }

  const normalizedCode = parsed.data.code.trim().toUpperCase();

  const result = await db.transaction(async (tx) => {
    const lockedVouchers = await tx.execute(
      sql`SELECT id, partner_id, amount, status, expires_at FROM vouchers WHERE code = ${normalizedCode} FOR UPDATE`
    );
    const voucher = lockedVouchers[0] as
      | {
          id: string;
          partner_id: string;
          amount: number;
          status: string;
          expires_at: Date;
        }
      | undefined;

    if (!voucher) return { error: "Kode voucher tidak ditemukan", status: 404 as const };
    if (voucher.status !== "ACTIVE") {
      return { error: `Voucher sudah berstatus ${voucher.status}`, status: 409 as const };
    }
    if (new Date(voucher.expires_at).getTime() < Date.now()) {
      await tx.update(vouchers).set({ status: "EXPIRED" }).where(eq(vouchers.id, voucher.id));
      return { error: "Kode voucher sudah kedaluwarsa", status: 410 as const };
    }

    const lockedWallets = await tx.execute(
      sql`SELECT id, balance FROM wallets WHERE user_id = ${user.id} FOR UPDATE`
    );
    const wallet = lockedWallets[0] as { id: string; balance: number } | undefined;
    if (!wallet) return { error: "Wallet tidak ditemukan", status: 404 as const };

    const amount = Number(voucher.amount);
    const balanceBefore = Number(wallet.balance);
    const balanceAfter = balanceBefore + amount;

    await tx
      .update(vouchers)
      .set({ status: "CLAIMED", claimedBy: user.id, claimedAt: new Date() })
      .where(eq(vouchers.id, voucher.id));

    await tx
      .update(wallets)
      .set({ balance: balanceAfter, updatedAt: new Date() })
      .where(eq(wallets.id, wallet.id));

    await tx.insert(walletTransactions).values({
      walletId: wallet.id,
      partnerId: voucher.partner_id,
      type: "VOUCHER_CLAIM",
      amount,
      balanceBefore,
      balanceAfter,
      referenceId: normalizedCode,
    });

    return { amount, balanceAfter, status: 200 as const };
  });

  if ("error" in result) {
    return c.json({ error: result.error }, result.status);
  }
  return c.json({
    message: "Voucher berhasil diklaim",
    credited_amount: result.amount,
    balance_after: result.balanceAfter,
  });
});

const withdrawSchema = z.object({
  bank_account_id: z.string().uuid(),
  amount: z.number().int().positive(),
});

walletRoutes.post("/withdraw", async (c) => {
  const sessionUser = c.get("user" as never) as { id: string };
  const body = await c.req.json().catch(() => null);
  const parsed = withdrawSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Payload pencairan tidak valid" }, 400);
  }

  let breakdown;
  try {
    breakdown = calculateWithdrawalBreakdown(parsed.data.amount);
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : "Nominal tidak valid" },
      400
    );
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, sessionUser.id))
    .limit(1);
  if (!user) return c.json({ error: "User tidak ditemukan" }, 404);

  const [bank] = await db
    .select()
    .from(bankAccounts)
    .where(
      and(
        eq(bankAccounts.id, parsed.data.bank_account_id),
        eq(bankAccounts.userId, sessionUser.id)
      )
    )
    .limit(1);
  if (!bank) return c.json({ error: "Rekening bank tidak ditemukan" }, 404);

  if (!isAccountNameMatched(user.fullName, bank.accountHolderName)) {
    return c.json(
      { error: "Nama pemilik rekening tujuan harus sesuai dengan nama akun Nayaka Anda." },
      403
    );
  }

  const result = await db.transaction(async (tx) => {
    const lockedWallets = await tx.execute(
      sql`SELECT id, balance FROM wallets WHERE user_id = ${sessionUser.id} FOR UPDATE`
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
        userId: sessionUser.id,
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
    return c.json({ error: result.error }, result.status);
  }
  return c.json(
    { withdrawal: result.withdrawal, balance_after: result.balanceAfter },
    201
  );
});
