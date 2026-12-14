import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import { eq, and, or, desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { partners, vouchers, users, walletTransactions, wallets, auditLogs } from "@/db/schema";
import { generateVoucherCode, verifyHmacSignature } from "@/lib/security";
import { getUserFromSessionToken, SESSION_COOKIE } from "@/lib/auth";
import { sendVoucherEmail } from "@/lib/mailer";

export const partnerRoutes = new Hono();

partnerRoutes.on("HEAD", ["/vouchers", "/transfers"], async (c) => {
  const apiKey = c.req.header("x-api-key");
  const signature = c.req.header("x-signature");
  const timestamp = c.req.header("x-timestamp");

  if (!apiKey || !signature || !timestamp) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const [partner] = await db
    .select()
    .from(partners)
    .where(and(eq(partners.apiKey, apiKey), eq(partners.status, "ACTIVE")))
    .limit(1);

  if (
    !partner ||
    !verifyHmacSignature({
      secret: partner.apiSecretHash,
      timestamp,
      rawBody: "",
      signature,
    })
  ) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  return c.body(null, 204);
});

const updateRateSchema = z.object({
  point_rate: z.number().positive().max(1_000_000),
});

partnerRoutes.get("/credentials", async (c) => {
  const actor = await getUserFromSessionToken(getCookie(c, SESSION_COOKIE));
  if (!actor || actor.role !== "PARTNER") {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const [userRow] = await db
    .select({ partnerId: users.partnerId })
    .from(users)
    .where(eq(users.id, actor.id))
    .limit(1);

  if (!userRow?.partnerId) {
    return c.json({ error: "Akun partner belum terhubung" }, 404);
  }

  const [partner] = await db
    .select({
      name: partners.name,
      apiKey: partners.apiKey,
      apiSecret: partners.apiSecretHash,
      pointRate: partners.pointRate,
      status: partners.status,
    })
    .from(partners)
    .where(eq(partners.id, userRow.partnerId))
    .limit(1);

  if (!partner) {
    return c.json({ error: "Partner tidak ditemukan" }, 404);
  }

  return c.json({ partner });
});

partnerRoutes.patch("/rate", async (c) => {
  const actor = await getUserFromSessionToken(getCookie(c, SESSION_COOKIE));
  if (!actor || actor.role !== "PARTNER") {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = updateRateSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Kurs konversi poin tidak valid" }, 400);
  }

  const [userRow] = await db
    .select({ partnerId: users.partnerId })
    .from(users)
    .where(eq(users.id, actor.id))
    .limit(1);

  if (!userRow?.partnerId) {
    return c.json({ error: "Akun partner belum terhubung" }, 404);
  }

  const rateStr = parsed.data.point_rate.toFixed(4);
  await db.transaction(async (tx) => {
    await tx
      .update(partners)
      .set({ pointRate: rateStr })
      .where(eq(partners.id, userRow.partnerId!));

    await tx.insert(auditLogs).values({
      actorId: actor.id,
      actorRole: actor.role,
      action: "UPDATE_PARTNER_POINT_RATE",
      targetType: "PARTNER",
      targetId: userRow.partnerId!,
      metadata: JSON.stringify({ point_rate: rateStr }),
      ipAddress: c.req.header("x-forwarded-for") ?? null,
    });
  });

  return c.json({ point_rate: Number(rateStr) });
});

partnerRoutes.get("/vouchers", async (c) => {
  const actor = await getUserFromSessionToken(getCookie(c, SESSION_COOKIE));
  if (!actor || actor.role !== "PARTNER") {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const [userRow] = await db
    .select({ partnerId: users.partnerId })
    .from(users)
    .where(eq(users.id, actor.id))
    .limit(1);

  if (!userRow?.partnerId) {
    return c.json({ error: "Akun partner belum terhubung" }, 404);
  }

  const list = await db
    .select({
      code: vouchers.code,
      partnerTxId: vouchers.partnerTxId,
      customerEmail: vouchers.customerEmail,
      amount: vouchers.amount,
      status: vouchers.status,
      claimedAt: vouchers.claimedAt,
      createdAt: vouchers.createdAt,
      claimedByEmail: users.email,
    })
    .from(vouchers)
    .leftJoin(users, eq(vouchers.claimedBy, users.id))
    .where(eq(vouchers.partnerId, userRow.partnerId))
    .orderBy(desc(vouchers.createdAt))
    .limit(50);

  return c.json({ vouchers: list });
});

partnerRoutes.get("/transfers", async (c) => {
  const actor = await getUserFromSessionToken(getCookie(c, SESSION_COOKIE));
  if (!actor || actor.role !== "PARTNER") {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const [userRow] = await db
    .select({ partnerId: users.partnerId })
    .from(users)
    .where(eq(users.id, actor.id))
    .limit(1);

  if (!userRow?.partnerId) {
    return c.json({ error: "Akun partner belum terhubung" }, 404);
  }

  const list = await db
    .select({
      id: walletTransactions.id,
      partnerTxId: walletTransactions.referenceId,
      amount: walletTransactions.amount,
      createdAt: walletTransactions.createdAt,
      customerEmail: users.email,
    })
    .from(walletTransactions)
    .innerJoin(wallets, eq(walletTransactions.walletId, wallets.id))
    .innerJoin(users, eq(wallets.userId, users.id))
    .where(
      and(
        eq(walletTransactions.partnerId, userRow.partnerId),
        eq(walletTransactions.type, "DIRECT_TRANSFER")
      )
    )
    .orderBy(desc(walletTransactions.createdAt))
    .limit(50);

  return c.json({ transfers: list });
});

partnerRoutes.post("/vouchers/:code/resend", async (c) => {
  const actor = await getUserFromSessionToken(getCookie(c, SESSION_COOKIE));
  if (!actor || actor.role !== "PARTNER") {
    return c.json({ error: "Unauthorized" }, 401);
  }

  const [userRow] = await db
    .select({ partnerId: users.partnerId })
    .from(users)
    .where(eq(users.id, actor.id))
    .limit(1);

  if (!userRow?.partnerId) {
    return c.json({ error: "Akun partner belum terhubung" }, 404);
  }

  const oldCode = c.req.param("code").toUpperCase();
  const result = await db.transaction(async (tx) => {
    const locked = await tx.execute(
      sql`SELECT id, partner_id, partner_tx_id, customer_email, amount, status FROM vouchers WHERE code = ${oldCode} AND partner_id = ${userRow.partnerId} FOR UPDATE`
    );
    const oldV = locked[0] as
      | {
          id: string;
          partner_id: string;
          partner_tx_id: string;
          customer_email: string | null;
          amount: number;
          status: string;
        }
      | undefined;

    if (!oldV) return { error: "Voucher tidak ditemukan", status: 404 as const };
    if (oldV.status === "CLAIMED") {
      return { error: "Voucher sudah diklaim, tidak dapat dikirim ulang", status: 409 as const };
    }
    if (!oldV.customer_email) {
      return { error: "Email customer tidak tersedia pada voucher ini", status: 400 as const };
    }

    await tx
      .update(vouchers)
      .set({ status: "REVOKED" })
      .where(eq(vouchers.id, oldV.id));

    const newCode = generateVoucherCode("NYK");
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const [created] = await tx
      .insert(vouchers)
      .values({
        partnerId: oldV.partner_id,
        code: newCode,
        partnerTxId: oldV.partner_tx_id,
        customerEmail: oldV.customer_email,
        amount: Number(oldV.amount),
        status: "ACTIVE",
        expiresAt,
      })
      .returning();

    await tx.insert(auditLogs).values({
      actorId: actor.id,
      actorRole: actor.role,
      action: "RESEND_VOUCHER_EMAIL",
      targetType: "VOUCHER",
      targetId: created.id,
      metadata: JSON.stringify({ old_code: oldCode, new_code: newCode }),
      ipAddress: c.req.header("x-forwarded-for") ?? null,
    });

    return { created, status: 201 as const };
  });

  if ("error" in result) return c.json({ error: result.error }, result.status);
  await sendVoucherEmail(
    result.created.customerEmail!,
    result.created.code,
    result.created.amount,
    result.created.expiresAt
  );
  return c.json({
    old_code: oldCode,
    new_code: result.created.code,
    status: "ACTIVE",
  });
});

const createVoucherSchema = z.object({
  partner_tx_id: z.string().min(3).max(128),
  customer_email: z.string().email(),
  amount: z.number().int().positive(),
  expires_in_minutes: z.number().int().min(1).max(43_200).optional(),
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

  const { partner_tx_id, customer_email, amount, expires_in_minutes, expires_in_hours } = parsed.data;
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

  const expiresInMinutes =
    expires_in_minutes ?? (expires_in_hours ? expires_in_hours * 60 : 10);
  const expiresAt = new Date(Date.now() + expiresInMinutes * 60 * 1000);
  const [created] = await db
    .insert(vouchers)
    .values({
      partnerId: partner.id,
      code: generateVoucherCode("NYK"),
      partnerTxId: partner_tx_id,
      customerEmail: customer_email.toLowerCase(),
      amount,
      status: "ACTIVE",
      expiresAt,
    })
    .returning();

  await sendVoucherEmail(customer_email.toLowerCase(), created.code, created.amount, created.expiresAt);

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
