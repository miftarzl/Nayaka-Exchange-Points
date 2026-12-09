import { Hono } from "hono";
import { z } from "zod";
import { eq, and, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { partners, vouchers, users, walletTransactions, wallets } from "@/db/schema";
import { generateVoucherCode, verifyHmacSignature } from "@/lib/security";

export const partnerRoutes = new Hono();

const createVoucherSchema = z.object({
  partner_tx_id: z.string().min(3).max(128),
  amount: z.number().int().positive(),
  expires_in_hours: z.number().int().min(1).max(720).optional(),
});

partnerRoutes.post("/vouchers", async (c) => {
  const apiKey = c.req.header("x-api-key");
  const signature = c.req.header("x-signature");
  const timestamp = c.req.header("x-timestamp");
  const idempotencyKey = c.req.header("idempotency-key");

  if (!apiKey || !signature || !timestamp || !idempotencyKey) {
    return c.json({ error: "Missing partner auth or idempotency headers" }, 401);
  }

  const rawBody = await c.req.text();
  const [partner] = await db
    .select()
    .from(partners)
    .where(and(eq(partners.apiKey, apiKey), eq(partners.status, "ACTIVE")))
    .limit(1);

  if (!partner) return c.json({ error: "Invalid or inactive partner" }, 401);

  if (!verifyHmacSignature({ secret: partner.apiSecretHash, timestamp, rawBody, signature })) {
    return c.json({ error: "Invalid HMAC signature" }, 401);
  }

  const parsed = createVoucherSchema.safeParse(JSON.parse(rawBody));
  if (!parsed.success) return c.json({ error: "Validation failed" }, 400);

  const { partner_tx_id, amount, expires_in_hours } = parsed.data;
  const existing = await db
    .select()
    .from(vouchers)
    .where(and(eq(vouchers.partnerId, partner.id), eq(vouchers.partnerTxId, partner_tx_id)))
    .limit(1);

  if (existing.length > 0) {
    return c.json({
      code: existing[0].code,
      amount: existing[0].amount,
      status: existing[0].status,
      expires_at: existing[0].expiresAt,
      idempotent_replay: true,
    });
  }

  const hours = expires_in_hours ?? Number(partner.defaultExpiryHours);
  const expiresAt = new Date(Date.now() + hours * 3600 * 1000);
  const [created] = await db
    .insert(vouchers)
    .values({
      partnerId: partner.id,
      code: generateVoucherCode("NYK"),
      partnerTxId: partner_tx_id,
      amount,
      status: "ACTIVE",
      expiresAt,
    })
    .returning();

  return c.json(
    {
      code: created.code,
      amount: created.amount,
      status: created.status,
      expires_at: created.expiresAt,
    },
    201
  );
});

const directTransferSchema = z.object({
  partner_tx_id: z.string().min(3).max(128),
  user_identifier: z.string().min(3),
  points: z.number().int().positive(),
});

partnerRoutes.post("/transfers", async (c) => {
  const apiKey = c.req.header("x-api-key");
  const signature = c.req.header("x-signature");
  const timestamp = c.req.header("x-timestamp");
  const idempotencyKey = c.req.header("idempotency-key");

  if (!apiKey || !signature || !timestamp || !idempotencyKey) {
    return c.json({ error: "Missing partner auth or idempotency headers" }, 401);
  }

  const rawBody = await c.req.text();
  const [partner] = await db
    .select()
    .from(partners)
    .where(and(eq(partners.apiKey, apiKey), eq(partners.status, "ACTIVE")))
    .limit(1);

  if (!partner) return c.json({ error: "Invalid or inactive partner" }, 401);

  if (!verifyHmacSignature({ secret: partner.apiSecretHash, timestamp, rawBody, signature })) {
    return c.json({ error: "Invalid HMAC signature" }, 401);
  }

  const parsed = directTransferSchema.safeParse(JSON.parse(rawBody));
  if (!parsed.success) return c.json({ error: "Validation failed" }, 400);

  const { partner_tx_id, user_identifier, points } = parsed.data;
  const amountIdr = Math.round(points * Number(partner.pointRate));
  if (amountIdr <= 0) return c.json({ error: "Converted amount must be > 0" }, 400);

  const [user] = await db
    .select()
    .from(users)
    .where(or(eq(users.email, user_identifier), eq(users.phone, user_identifier)))
    .limit(1);

  if (!user || !user.isActive) return c.json({ error: "Target user not found" }, 404);

  const result = await db.transaction(async (tx) => {
    const existingTx = await tx
      .select()
      .from(walletTransactions)
      .where(
        and(
          eq(walletTransactions.partnerId, partner.id),
          eq(walletTransactions.idempotencyKey, idempotencyKey)
        )
      )
      .limit(1);

    if (existingTx.length > 0) return { tx: existingTx[0], replay: true };

    const lockedWallets = await tx.execute(
      sql`SELECT id, balance FROM wallets WHERE user_id = ${user.id} FOR UPDATE`
    );
    const walletRow = lockedWallets[0] as { id: string; balance: number } | undefined;
    if (!walletRow) throw new Error("Wallet not found");

    const balanceBefore = Number(walletRow.balance);
    const balanceAfter = balanceBefore + amountIdr;

    await tx
      .update(wallets)
      .set({ balance: balanceAfter, updatedAt: new Date() })
      .where(eq(wallets.id, walletRow.id));

    const [createdTx] = await tx
      .insert(walletTransactions)
      .values({
        walletId: walletRow.id,
        partnerId: partner.id,
        type: "DIRECT_TRANSFER",
        amount: amountIdr,
        balanceBefore,
        balanceAfter,
        referenceId: partner_tx_id,
        idempotencyKey,
      })
      .returning();

    return { tx: createdTx, replay: false };
  });

  return c.json({
    nayaka_tx_id: result.tx.id,
    amount_idr: result.tx.amount,
    balance_after: result.tx.balanceAfter,
    idempotent_replay: result.replay,
  });
});
