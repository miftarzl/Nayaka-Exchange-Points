import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  splitBillMembers,
  splitBills,
  users,
  wallets,
  walletTransactions,
  type SplitBillLineItem,
} from "@/db/schema";
import { getUserFromSessionToken, SESSION_COOKIE } from "@/lib/auth";
import { calculateSplitBillShares } from "@/lib/split-bill";

export const splitBillRoutes = new Hono();

splitBillRoutes.use("/*", async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE);
  const user = await getUserFromSessionToken(token);
  if (!user || user.role !== "USER") {
    return c.json({ error: "Unauthorized: silakan login terlebih dahulu" }, 401);
  }
  c.set("user" as never, user as never);
  await next();
});

const MAX_RECEIPT_BYTES = 10 * 1024 * 1024;
const MAX_RECEIPT_REQUEST_BYTES = MAX_RECEIPT_BYTES + 64 * 1024;

splitBillRoutes.post(
  "/receipt-ocr",
  bodyLimit({ maxSize: MAX_RECEIPT_REQUEST_BYTES }),
  async (c) => {
    let formData: FormData;
    try {
      formData = await c.req.formData();
    } catch (error) {
      if (error instanceof TypeError) {
        return c.json({ error: "Form foto struk tidak valid." }, 400);
      }
      throw error;
    }

    const image = formData.get("image");
    if (!(image instanceof File) || image.size === 0) {
      return c.json({ error: "Pilih foto struk untuk diproses." }, 400);
    }
    if (image.size > MAX_RECEIPT_BYTES) {
      return c.json({ error: "Ukuran gambar maksimal 10 MB." }, 413);
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(image.type)) {
      return c.json({ error: "Format foto harus JPG, PNG, atau WEBP." }, 415);
    }

    const ocrUrl = process.env.PADDLE_OCR_URL;
    const ocrApiKey = process.env.PADDLE_OCR_API_KEY;
    if (!ocrUrl || !ocrApiKey) {
      return c.json({ error: "Layanan PaddleOCR belum dikonfigurasi." }, 503);
    }

    const payload = new FormData();
    payload.append("image", image, image.name || "receipt");

    let response: Response;
    try {
      response = await fetch(ocrUrl, {
        method: "POST",
        headers: { Authorization: `Bearer ${ocrApiKey}` },
        body: payload,
        signal: AbortSignal.timeout(120_000),
      });
    } catch (error) {
      if (!(error instanceof TypeError) && !(error instanceof DOMException)) {
        throw error;
      }
      return c.json({ error: "Layanan PaddleOCR lokal tidak dapat dijangkau." }, 502);
    }

    const result: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status === 413) {
        return c.json({ error: "Ukuran gambar maksimal 10 MB." }, 413);
      }
      if (response.status === 400 || response.status === 415) {
        return c.json({ error: "File gambar tidak valid atau tidak didukung." }, 400);
      }
      return c.json({ error: "PaddleOCR lokal gagal memproses foto." }, 502);
    }
    if (
      typeof result !== "object" ||
      result === null ||
      !("text" in result) ||
      typeof result.text !== "string"
    ) {
      return c.json({ error: "Respons PaddleOCR tidak valid." }, 502);
    }

    return c.json({ text: result.text });
  }
);

const lookupSchema = z.object({
  email: z.string().email().max(254),
});

const billPayloadSchema = z.object({
  title: z.string().trim().min(1).max(120),
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(100),
        amount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
        consumerIds: z.array(z.string().uuid()).min(1).max(21),
      })
    )
    .min(1)
    .max(100),
  taxAmount: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  serviceAmount: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  members: z
    .array(
      z.object({
        userId: z.string().uuid(),
        email: z.string().email().max(254),
      })
    )
    .min(1)
    .max(20),
});
const createBillSchema = billPayloadSchema.extend({
  idempotencyKey: z.string().uuid(),
});

type BillPayload = z.infer<typeof billPayloadSchema>;
type SessionUser = { id: string; fullName: string };
type ResolvedMember = { id: string; email: string; fullName: string };
type ResolveBillResult =
  | {
      members: ResolvedMember[];
      items: SplitBillLineItem[];
      calculation: ReturnType<typeof calculateSplitBillShares>;
    }
  | { error: string; status: 400 | 404 | 409 };

async function resolveBillPayload(
  payload: BillPayload,
  payerId: string
): Promise<ResolveBillResult> {
  const emails = payload.members.map((member) => member.email.trim().toLowerCase());
  const memberIds = payload.members.map((member) => member.userId);
  if (
    new Set(emails).size !== emails.length ||
    new Set(memberIds).size !== memberIds.length
  ) {
    return { error: "Email teman tidak boleh duplikat", status: 400 };
  }

  const foundUsers = await db
    .select({
      id: users.id,
      email: users.email,
      fullName: users.fullName,
      role: users.role,
      isActive: users.isActive,
    })
    .from(users)
    .where(inArray(users.email, emails));

  const members: ResolvedMember[] = [];
  for (const [index, submitted] of payload.members.entries()) {
    const email = emails[index];
    const found = foundUsers.find(
      (candidate) => candidate.id === submitted.userId && candidate.email === email
    );
    if (!found || found.role !== "USER" || !found.isActive || found.id === payerId) {
      return {
        error: "Teman tidak valid. Verifikasi kembali email akun teman.",
        status: 404,
      };
    }
    members.push({
      id: found.id,
      email: found.email,
      fullName: found.fullName,
    });
  }

  const participantIds = [payerId, ...members.map((member) => member.id)];
  const participantSet = new Set(participantIds);
  const items = payload.items.map((item) => ({
    name: item.name.trim(),
    amount: item.amount,
    consumerIds: item.consumerIds,
  }));
  if (
    items.some((item) =>
      item.consumerIds.some((consumerId) => !participantSet.has(consumerId))
    )
  ) {
    return { error: "Item hanya dapat dibagikan dengan peserta terverifikasi", status: 400 };
  }

  let calculation: ReturnType<typeof calculateSplitBillShares>;
  try {
    calculation = calculateSplitBillShares({
      participantIds,
      items,
      taxAmount: payload.taxAmount,
      serviceAmount: payload.serviceAmount,
    });
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Pembagian tagihan tidak valid",
      status: 400,
    };
  }

  if (
    members.some(
      (member) =>
        calculation.shares.find((share) => share.userId === member.id)?.totalAmount === 0
    )
  ) {
    return {
      error: "Pastikan setiap teman mendapat bagian item dengan nominal lebih dari Rp0.",
      status: 400,
    };
  }

  return { members, items, calculation };
}

function getSessionUser(c: { get(key: never): unknown }): SessionUser {
  return c.get("user" as never) as SessionUser;
}

splitBillRoutes.post("/lookup", async (c) => {
  const sessionUser = getSessionUser(c);
  const body = await c.req.json().catch(() => null);
  const parsed = lookupSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Email tidak valid" }, 400);

  const email = parsed.data.email.trim().toLowerCase();
  const [friend] = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      role: users.role,
      isActive: users.isActive,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (
    !friend ||
    !friend.isActive ||
    friend.role !== "USER" ||
    friend.id === sessionUser.id
  ) {
    return c.json({ error: "Akun teman tidak ditemukan" }, 404);
  }

  return c.json({ user: { id: friend.id, fullName: friend.fullName } });
});

splitBillRoutes.post("/preview", async (c) => {
  const sessionUser = getSessionUser(c);
  const body = await c.req.json().catch(() => null);
  const parsed = billPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Data tagihan tidak valid" }, 400);
  }

  const resolved = await resolveBillPayload(parsed.data, sessionUser.id);
  if ("error" in resolved) {
    return c.json({ error: resolved.error }, resolved.status);
  }

  const names = new Map([
    [sessionUser.id, sessionUser.fullName],
    ...resolved.members.map((member) => [member.id, member.fullName] as const),
  ]);
  return c.json({
    ...resolved.calculation,
    shares: resolved.calculation.shares.map((share) => ({
      ...share,
      fullName: names.get(share.userId) ?? "Peserta",
    })),
  });
});

splitBillRoutes.post("/", async (c) => {
  const sessionUser = getSessionUser(c);
  const body = await c.req.json().catch(() => null);
  const parsed = createBillSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Data tagihan tidak valid" }, 400);
  }

  const resolved = await resolveBillPayload(parsed.data, sessionUser.id);
  if ("error" in resolved) {
    return c.json({ error: resolved.error }, resolved.status);
  }

  const result = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(splitBills)
      .where(
        and(
          eq(splitBills.payerUserId, sessionUser.id),
          eq(splitBills.idempotencyKey, parsed.data.idempotencyKey)
        )
      )
      .limit(1);
    if (existing) return { bill: existing, created: false };

    const [bill] = await tx
      .insert(splitBills)
      .values({
        idempotencyKey: parsed.data.idempotencyKey,
        payerUserId: sessionUser.id,
        title: parsed.data.title.trim(),
        items: resolved.items,
        subtotal: resolved.calculation.subtotal,
        taxAmount: resolved.calculation.taxAmount,
        serviceAmount: resolved.calculation.serviceAmount,
        totalAmount: resolved.calculation.totalAmount,
      })
      .onConflictDoNothing({
        target: [splitBills.payerUserId, splitBills.idempotencyKey],
      })
      .returning();

    if (!bill) {
      const [duplicate] = await tx
        .select()
        .from(splitBills)
        .where(
          and(
            eq(splitBills.payerUserId, sessionUser.id),
            eq(splitBills.idempotencyKey, parsed.data.idempotencyKey)
          )
        )
        .limit(1);
      if (!duplicate) throw new Error("Split bill idempotency conflict");
      return { bill: duplicate, created: false };
    }

    const memberRows = resolved.members.map((member) => ({
      billId: bill.id,
      userId: member.id,
      amount:
        resolved.calculation.shares.find((share) => share.userId === member.id)
          ?.totalAmount ?? 0,
    }));
    await tx.insert(splitBillMembers).values(memberRows);
    return { bill, created: true };
  });

  return c.json({ bill: result.bill }, result.created ? 201 : 200);
});

splitBillRoutes.get("/", async (c) => {
  const sessionUser = getSessionUser(c);
  const ownedBills = await db
    .select()
    .from(splitBills)
    .where(eq(splitBills.payerUserId, sessionUser.id))
    .orderBy(desc(splitBills.createdAt))
    .limit(50);

  const ownedBillIds = ownedBills.map((bill) => bill.id);
  const sentMembers =
    ownedBillIds.length > 0
      ? await db
          .select({
            id: splitBillMembers.id,
            billId: splitBillMembers.billId,
            userId: splitBillMembers.userId,
            fullName: users.fullName,
            amount: splitBillMembers.amount,
            status: splitBillMembers.status,
            createdAt: splitBillMembers.createdAt,
            respondedAt: splitBillMembers.respondedAt,
          })
          .from(splitBillMembers)
          .innerJoin(users, eq(splitBillMembers.userId, users.id))
          .where(inArray(splitBillMembers.billId, ownedBillIds))
      : [];

  const received = await db
    .select({
      memberId: splitBillMembers.id,
      billId: splitBills.id,
      title: splitBills.title,
      items: splitBills.items,
      subtotal: splitBills.subtotal,
      taxAmount: splitBills.taxAmount,
      serviceAmount: splitBills.serviceAmount,
      totalAmount: splitBills.totalAmount,
      billStatus: splitBills.status,
      payerFullName: users.fullName,
      amount: splitBillMembers.amount,
      status: splitBillMembers.status,
      createdAt: splitBillMembers.createdAt,
      respondedAt: splitBillMembers.respondedAt,
    })
    .from(splitBillMembers)
    .innerJoin(splitBills, eq(splitBillMembers.billId, splitBills.id))
    .innerJoin(users, eq(splitBills.payerUserId, users.id))
    .where(eq(splitBillMembers.userId, sessionUser.id))
    .orderBy(desc(splitBillMembers.createdAt))
    .limit(50);

  return c.json({
    user: { id: sessionUser.id, fullName: sessionUser.fullName },
    sent: ownedBills.map((bill) => ({
      ...bill,
      members: sentMembers.filter((member) => member.billId === bill.id),
    })),
    received,
  });
});

const responseSchema = z.object({
  decision: z.enum(["accept", "decline"]),
});

splitBillRoutes.post("/members/:memberId/respond", async (c) => {
  const sessionUser = getSessionUser(c);
  const memberId = z.string().uuid().safeParse(c.req.param("memberId"));
  if (!memberId.success) return c.json({ error: "Request tidak valid" }, 400);

  const body = await c.req.json().catch(() => null);
  const parsed = responseSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Pilihan respons tidak valid" }, 400);

  const result = await db.transaction(async (tx) => {
    const [member] = await tx
      .select()
      .from(splitBillMembers)
      .where(
        and(
          eq(splitBillMembers.id, memberId.data),
          eq(splitBillMembers.userId, sessionUser.id)
        )
      )
      .for("update");
    if (!member) return { error: "Request split bill tidak ditemukan", status: 404 as const };
    if (member.status !== "PENDING") {
      return { error: "Request split bill sudah diproses", status: 409 as const };
    }

    const [bill] = await tx
      .select()
      .from(splitBills)
      .where(eq(splitBills.id, member.billId))
      .for("update");
    if (!bill || bill.status !== "OPEN") {
      return { error: "Tagihan ini sudah tidak aktif", status: 409 as const };
    }

    const now = new Date();
    if (parsed.data.decision === "decline") {
      await tx
        .update(splitBillMembers)
        .set({ status: "DECLINED", respondedAt: now })
        .where(eq(splitBillMembers.id, member.id));
      return { memberStatus: "DECLINED" as const };
    }

    const lockedWallets = new Map<
      string,
      { id: string; balance: number }
    >();
    for (const userId of [sessionUser.id, bill.payerUserId].sort()) {
      const [wallet] = await tx
        .select({ id: wallets.id, balance: wallets.balance })
        .from(wallets)
        .where(eq(wallets.userId, userId))
        .for("update");
      if (wallet) lockedWallets.set(userId, wallet);
    }

    const friendWallet = lockedWallets.get(sessionUser.id);
    const payerWallet = lockedWallets.get(bill.payerUserId);
    if (!friendWallet || !payerWallet) {
      return { error: "Wallet peserta tidak ditemukan", status: 404 as const };
    }
    if (friendWallet.balance < member.amount) {
      return {
        error: "Saldo tidak mencukupi. Isi saldo lalu setujui request kembali.",
        status: 409 as const,
      };
    }

    const friendBalanceAfter = friendWallet.balance - member.amount;
    const payerBalanceAfter = payerWallet.balance + member.amount;
    if (!Number.isSafeInteger(payerBalanceAfter)) {
      return { error: "Saldo penerima melebihi batas aman", status: 409 as const };
    }

    await tx
      .update(wallets)
      .set({ balance: friendBalanceAfter, updatedAt: now })
      .where(eq(wallets.id, friendWallet.id));
    await tx
      .update(wallets)
      .set({ balance: payerBalanceAfter, updatedAt: now })
      .where(eq(wallets.id, payerWallet.id));

    await tx.insert(walletTransactions).values([
      {
        walletId: friendWallet.id,
        type: "SPLIT_BILL_TRANSFER",
        amount: -member.amount,
        balanceBefore: friendWallet.balance,
        balanceAfter: friendBalanceAfter,
        referenceId: bill.id,
      },
      {
        walletId: payerWallet.id,
        type: "SPLIT_BILL_TRANSFER",
        amount: member.amount,
        balanceBefore: payerWallet.balance,
        balanceAfter: payerBalanceAfter,
        referenceId: bill.id,
      },
    ]);

    await tx
      .update(splitBillMembers)
      .set({ status: "PAID", respondedAt: now })
      .where(eq(splitBillMembers.id, member.id));

    const unpaidMembers = await tx
      .select({ id: splitBillMembers.id })
      .from(splitBillMembers)
      .where(
        and(
          eq(splitBillMembers.billId, bill.id),
          ne(splitBillMembers.status, "PAID")
        )
      )
      .limit(1);
    const billStatus = unpaidMembers.length === 0 ? "SETTLED" : "OPEN";
    if (billStatus === "SETTLED") {
      await tx
        .update(splitBills)
        .set({ status: billStatus, updatedAt: now })
        .where(eq(splitBills.id, bill.id));
    }

    return {
      memberStatus: "PAID" as const,
      transferredAmount: member.amount,
      balanceAfter: friendBalanceAfter,
      billStatus,
    };
  });

  if ("error" in result) {
    return c.json({ error: result.error }, result.status);
  }
  return c.json(result);
});
