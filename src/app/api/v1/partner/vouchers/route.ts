import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq, and } from "drizzle-orm";
import { db } from "@/db";
import { partners, vouchers } from "@/db/schema";
import { generateVoucherCode, verifyHmacSignature } from "@/lib/security";

const createVoucherSchema = z.object({
  partner_tx_id: z.string().min(3).max(128),
  amount: z.number().int().positive(),
  expires_in_hours: z.number().int().min(1).max(720).optional(),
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

  // shortcut: memakai apiSecretHash sebagai secret HMAC di MVP; di produksi simpan secret terenkripsi
  const validSig = verifyHmacSignature({
    secret: partner.apiSecretHash,
    timestamp,
    rawBody,
    signature,
  });
  if (!validSig) {
    return NextResponse.json({ error: "Invalid HMAC signature" }, { status: 401 });
  }

  const parsed = createVoucherSchema.safeParse(JSON.parse(rawBody));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { partner_tx_id, amount, expires_in_hours } = parsed.data;
  const existing = await db
    .select()
    .from(vouchers)
    .where(
      and(
        eq(vouchers.partnerId, partner.id),
        eq(vouchers.partnerTxId, partner_tx_id)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    return NextResponse.json({
      code: existing[0].code,
      amount: existing[0].amount,
      status: existing[0].status,
      expires_at: existing[0].expiresAt,
      idempotent_replay: true,
    });
  }

  const hours = expires_in_hours ?? Number(partner.defaultExpiryHours);
  const expiresAt = new Date(Date.now() + hours * 3600 * 1000);
  const code = generateVoucherCode("NYK");

  const [created] = await db
    .insert(vouchers)
    .values({
      partnerId: partner.id,
      code,
      partnerTxId: partner_tx_id,
      amount,
      status: "ACTIVE",
      expiresAt,
    })
    .returning();

  return NextResponse.json(
    {
      code: created.code,
      amount: created.amount,
      status: created.status,
      expires_at: created.expiresAt,
    },
    { status: 201 }
  );
}
