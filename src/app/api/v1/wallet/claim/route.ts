import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { vouchers, wallets, walletTransactions } from "@/db/schema";

const claimSchema = z.object({
  user_id: z.string().uuid(),
  code: z.string().min(8).max(32),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = claimSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const { user_id, code } = parsed.data;
  const normalizedCode = code.trim().toUpperCase();

  try {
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

      if (!voucher) {
        return { error: "Kode voucher tidak ditemukan", status: 404 as const };
      }
      if (voucher.status !== "ACTIVE") {
        return {
          error: `Voucher sudah berstatus ${voucher.status}`,
          status: 409 as const,
        };
      }
      if (new Date(voucher.expires_at).getTime() < Date.now()) {
        await tx
          .update(vouchers)
          .set({ status: "EXPIRED" })
          .where(eq(vouchers.id, voucher.id));
        return { error: "Kode voucher sudah kedaluwarsa", status: 410 as const };
      }

      const lockedWallets = await tx.execute(
        sql`SELECT id, balance FROM wallets WHERE user_id = ${user_id} FOR UPDATE`
      );
      const wallet = lockedWallets[0] as { id: string; balance: number } | undefined;
      if (!wallet) {
        return { error: "Wallet user tidak ditemukan", status: 404 as const };
      }

      const amount = Number(voucher.amount);
      const balanceBefore = Number(wallet.balance);
      const balanceAfter = balanceBefore + amount;

      await tx
        .update(vouchers)
        .set({ status: "CLAIMED", claimedBy: user_id, claimedAt: new Date() })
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
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      message: "Voucher berhasil diklaim",
      credited_amount: result.amount,
      balance_after: result.balanceAfter,
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal memproses klaim voucher" },
      { status: 500 }
    );
  }
}
