import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq, and, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { partners, users, wallets, walletTransactions } from "@/db/schema";
import { verifyHmacSignature } from "@/lib/security";

const directTransferSchema = z.object({
  partner_tx_id: z.string().min(3).max(128),
  user_identifier: z.string().min(3), // email or phone
  points: z.number().int().positive(),
});

export async function POST(req: NextRequest) {
  const apiKey = req.headers.get("x-api-key");
  const signature = req.headers.get("x-signature");
  const timestamp = req.headers.get("x-timestamp");
  const idempotencyKey = req.headers.get("idempotency-key");

  if (!apiKey || !signature || !timestamp || !idempotencyKey) {
    return NextResponse.json(
      { error: "Missing required partner auth or idempotency headers" },
      { status: 401 }
    );
  }

  const rawBody = await req.text();
  const [partner] = await db
    .select()
    .from(partners)
    .where(and(eq(partners.apiKey, apiKey), eq(partners.status, "ACTIVE")))
    .limit(1);

  if (!partner) {
    return NextResponse.json({ error: "Invalid or inactive partner" }, { status: 401 });
  }

  const validSig = verifyHmacSignature({
    secret: partner.apiSecretHash,
    timestamp,
    rawBody,
    signature,
  });
  if (!validSig) {
    return NextResponse.json({ error: "Invalid HMAC signature" }, { status: 401 });
  }

  const parsed = directTransferSchema.safeParse(JSON.parse(rawBody));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { partner_tx_id, user_identifier, points } = parsed.data;
  const amountIdr = Math.round(points * Number(partner.pointRate));
  if (amountIdr <= 0) {
    return NextResponse.json({ error: "Converted amount must be > 0" }, { status: 400 });
  }

  const [user] = await db
    .select()
    .from(users)
    .where(
      or(eq(users.email, user_identifier), eq(users.phone, user_identifier))
    )
    .limit(1);

  if (!user || !user.isActive) {
    return NextResponse.json({ error: "Target user not found" }, { status: 404 });
  }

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

    if (existingTx.length > 0) {
      return { tx: existingTx[0], replay: true };
    }

    const lockedWallets = await tx.execute(
      sql`SELECT id, balance FROM wallets WHERE user_id = ${user.id} FOR UPDATE`
    );
    const walletRow = lockedWallets[0] as { id: string; balance: number } | undefined;
    if (!walletRow) {
      throw new Error("Wallet not found for user");
    }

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

  return NextResponse.json({
    nayaka_tx_id: result.tx.id,
    amount_idr: result.tx.amount,
    balance_after: result.tx.balanceAfter,
    idempotent_replay: result.replay,
  });
}
