import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { withdrawals, wallets, walletTransactions, auditLogs } from "@/db/schema";
import { getUserFromSessionToken, SESSION_COOKIE } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";

export const adminRoutes = new Hono();

const processSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  proof_r2_key: z.string().min(3).optional(),
});

adminRoutes.post("/withdrawals/:id/process", async (c) => {
  const actor = await getUserFromSessionToken(getCookie(c, SESSION_COOKIE));
  if (!actor || !hasPermission(actor.role, "admin:withdrawals_process")) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = processSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Payload tidak valid" }, 400);

  const { action, proof_r2_key } = parsed.data;
  const result = await db.transaction(async (tx) => {
    const lockedWd = await tx.execute(
      sql`SELECT id, user_id, amount, status FROM withdrawals WHERE id = ${id} FOR UPDATE`
    );
    const wd = lockedWd[0] as
      | { id: string; user_id: string; amount: number; status: string }
      | undefined;

    if (!wd) return { error: "Withdrawal tidak ditemukan", status: 404 as const };
    if (wd.status !== "PENDING") {
      return { error: `Withdrawal sudah berstatus ${wd.status}`, status: 409 as const };
    }

    const nextStatus = action === "APPROVE" ? "SUCCESS" : "REJECTED";
    await tx
      .update(withdrawals)
      .set({
        status: nextStatus,
        proofR2Key: proof_r2_key ?? null,
        processedBy: actor.id,
      })
      .where(eq(withdrawals.id, wd.id));

    if (action === "REJECT") {
      const lockedWallets = await tx.execute(
        sql`SELECT id, balance FROM wallets WHERE user_id = ${wd.user_id} FOR UPDATE`
      );
      const wallet = lockedWallets[0] as { id: string; balance: number } | undefined;
      if (wallet) {
        const balanceBefore = Number(wallet.balance);
        const refundAmount = Number(wd.amount);
        const balanceAfter = balanceBefore + refundAmount;

        await tx
          .update(wallets)
          .set({ balance: balanceAfter, updatedAt: new Date() })
          .where(eq(wallets.id, wallet.id));

        await tx.insert(walletTransactions).values({
          walletId: wallet.id,
          type: "WITHDRAWAL_REFUND",
          amount: refundAmount,
          balanceBefore,
          balanceAfter,
          referenceId: wd.id,
        });
      }
    }

    await tx.insert(auditLogs).values({
      actorId: actor.id,
      actorRole: actor.role,
      action: `WITHDRAWAL_${action}`,
      targetType: "WITHDRAWAL",
      targetId: wd.id,
      metadata: JSON.stringify({ proof_r2_key: proof_r2_key ?? null }),
      ipAddress: c.req.header("x-forwarded-for") ?? null,
    });

    return { status: 200 as const, nextStatus };
  });

  if ("error" in result) return c.json({ error: result.error }, result.status);
  return c.json({ id, status: result.nextStatus });
});
