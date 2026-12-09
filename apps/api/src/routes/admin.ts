import crypto from "node:crypto";
import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import { eq, desc, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  withdrawals,
  wallets,
  walletTransactions,
  auditLogs,
  partners,
  vouchers,
  users,
  bankAccounts,
} from "@/db/schema";
import { getUserFromSessionToken, hashPassword, SESSION_COOKIE } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";

export const adminRoutes = new Hono();

// Semua endpoint admin wajib login sebagai ADMIN atau SUPERADMIN
adminRoutes.use("/*", async (c, next) => {
  const actor = await getUserFromSessionToken(getCookie(c, SESSION_COOKIE));
  if (!actor || (actor.role !== "ADMIN" && actor.role !== "SUPERADMIN")) {
    return c.json({ error: "Forbidden" }, 403);
  }
  c.set("actor" as never, actor as never);
  await next();
});

adminRoutes.get("/overview", async (c) => {
  const [recentWithdrawals, partnerList, recentVouchers] = await Promise.all([
    db
      .select({
        id: withdrawals.id,
        userName: users.fullName,
        bankCode: bankAccounts.bankCode,
        accountNumberMasked: bankAccounts.accountNumberMasked,
        accountHolderName: bankAccounts.accountHolderName,
        amount: withdrawals.amount,
        netAmount: withdrawals.netAmount,
        status: withdrawals.status,
        createdAt: withdrawals.createdAt,
      })
      .from(withdrawals)
      .innerJoin(users, eq(withdrawals.userId, users.id))
      .innerJoin(bankAccounts, eq(withdrawals.bankAccountId, bankAccounts.id))
      .orderBy(desc(withdrawals.createdAt))
      .limit(20),
    db
      .select({
        id: partners.id,
        name: partners.name,
        apiKey: partners.apiKey,
        pointRate: partners.pointRate,
        status: partners.status,
      })
      .from(partners)
      .orderBy(desc(partners.createdAt)),
    db
      .select({
        id: vouchers.id,
        code: vouchers.code,
        partnerTxId: vouchers.partnerTxId,
        amount: vouchers.amount,
        status: vouchers.status,
        expiresAt: vouchers.expiresAt,
      })
      .from(vouchers)
      .orderBy(desc(vouchers.createdAt))
      .limit(20),
  ]);

  return c.json({
    withdrawals: recentWithdrawals,
    partners: partnerList,
    vouchers: recentVouchers,
  });
});

const createPartnerSchema = z.object({
  name: z.string().min(2).max(100),
  point_rate: z.number().positive().default(1),
});

adminRoutes.post("/partners", async (c) => {
  const actor = c.get("actor" as never) as { id: string; role: "ADMIN" | "SUPERADMIN" };
  if (!hasPermission(actor.role, "admin:partners_manage")) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = createPartnerSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Payload tidak valid" }, 400);

  const apiKey = `nyk_live_${crypto.randomBytes(12).toString("hex")}`;
  const apiSecret = crypto.randomBytes(24).toString("hex");

  const [created] = await db.transaction(async (tx) => {
    const [p] = await tx
      .insert(partners)
      .values({
        name: parsed.data.name,
        apiKey,
        apiSecretHash: apiSecret,
        pointRate: parsed.data.point_rate.toFixed(4),
        status: "ACTIVE",
      })
      .returning();

    await tx.insert(auditLogs).values({
      actorId: actor.id,
      actorRole: actor.role,
      action: "CREATE_PARTNER",
      targetType: "PARTNER",
      targetId: p.id,
      metadata: JSON.stringify({ name: p.name }),
      ipAddress: c.req.header("x-forwarded-for") ?? null,
    });

    return [p];
  });

  return c.json({ partner: created, api_secret_once: apiSecret }, 201);
});

adminRoutes.patch("/partners/:id/status", async (c) => {
  const actor = c.get("actor" as never) as { id: string; role: "ADMIN" | "SUPERADMIN" };
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const status = body?.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE";

  await db.transaction(async (tx) => {
    await tx.update(partners).set({ status }).where(eq(partners.id, id));
    await tx.insert(auditLogs).values({
      actorId: actor.id,
      actorRole: actor.role,
      action: "UPDATE_PARTNER_STATUS",
      targetType: "PARTNER",
      targetId: id,
      metadata: JSON.stringify({ status }),
      ipAddress: c.req.header("x-forwarded-for") ?? null,
    });
  });

  return c.json({ id, status });
});

const updatePartnerSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  point_rate: z.number().positive().optional(),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
});

adminRoutes.patch("/partners/:id", async (c) => {
  const actor = c.get("actor" as never) as { id: string; role: "ADMIN" | "SUPERADMIN" };
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = updatePartnerSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Payload tidak valid" }, 400);

  const updates: Partial<typeof partners.$inferInsert> = {};
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.point_rate !== undefined) updates.pointRate = parsed.data.point_rate.toFixed(4);
  if (parsed.data.status !== undefined) updates.status = parsed.data.status;

  const [updated] = await db
    .update(partners)
    .set(updates)
    .where(eq(partners.id, id))
    .returning();

  if (!updated) return c.json({ error: "Partner tidak ditemukan" }, 404);

  await db.insert(auditLogs).values({
    actorId: actor.id,
    actorRole: actor.role,
    action: "UPDATE_PARTNER",
    targetType: "PARTNER",
    targetId: id,
    metadata: JSON.stringify(updates),
    ipAddress: c.req.header("x-forwarded-for") ?? null,
  });

  return c.json({ partner: updated });
});

adminRoutes.delete("/partners/:id", async (c) => {
  const actor = c.get("actor" as never) as { id: string; role: "ADMIN" | "SUPERADMIN" };
  const id = c.req.param("id");
  const [suspended] = await db
    .update(partners)
    .set({ status: "SUSPENDED" })
    .where(eq(partners.id, id))
    .returning({ id: partners.id });

  if (!suspended) return c.json({ error: "Partner tidak ditemukan" }, 404);

  await db.insert(auditLogs).values({
    actorId: actor.id,
    actorRole: actor.role,
    action: "SUSPEND_PARTNER",
    targetType: "PARTNER",
    targetId: id,
    ipAddress: c.req.header("x-forwarded-for") ?? null,
  });

  return c.json({ id, status: "SUSPENDED" });
});

adminRoutes.post("/vouchers/:code/revoke", async (c) => {
  const actor = c.get("actor" as never) as { id: string; role: "ADMIN" | "SUPERADMIN" };
  if (!hasPermission(actor.role, "admin:vouchers_revoke")) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const code = c.req.param("code").toUpperCase();
  const [updated] = await db
    .update(vouchers)
    .set({ status: "REVOKED" })
    .where(eq(vouchers.code, code))
    .returning();

  if (!updated) return c.json({ error: "Voucher tidak ditemukan" }, 404);

  await db.insert(auditLogs).values({
    actorId: actor.id,
    actorRole: actor.role,
    action: "REVOKE_VOUCHER",
    targetType: "VOUCHER",
    targetId: updated.id,
    metadata: JSON.stringify({ code }),
    ipAddress: c.req.header("x-forwarded-for") ?? null,
  });

  return c.json({ code, status: "REVOKED" });
});

const processSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  proof_r2_key: z.string().min(3).optional(),
});

adminRoutes.post("/withdrawals/:id/process", async (c) => {
  const actor = c.get("actor" as never) as { id: string; role: "ADMIN" | "SUPERADMIN" };
  if (!hasPermission(actor.role, "admin:withdrawals_process")) {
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

// --- CRUD Manajemen User (Customer, Partner, Admin) ---
adminRoutes.get("/users", async (c) => {
  const list = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      phone: users.phone,
      role: users.role,
      isActive: users.isActive,
      partnerId: users.partnerId,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(50);

  return c.json({ users: list });
});

const createUserSchema = z.object({
  full_name: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().min(8).max(20),
  password: z.string().min(8),
  role: z.enum(["USER", "PARTNER", "ADMIN"]).default("USER"),
  partner_id: z.string().uuid().optional(),
});

adminRoutes.post("/users", async (c) => {
  const actor = c.get("actor" as never) as { id: string; role: "ADMIN" | "SUPERADMIN" };
  const body = await c.req.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Payload user tidak valid" }, 400);

  const { full_name, email, phone, password, role, partner_id } = parsed.data;
  if (role === "ADMIN" && actor.role !== "SUPERADMIN") {
    return c.json(
      { error: "Forbidden: hanya Superadmin yang dapat membuat akun Admin" },
      403
    );
  }

  const created = await db.transaction(async (tx) => {
    const [u] = await tx
      .insert(users)
      .values({
        fullName: full_name,
        email: email.toLowerCase(),
        phone,
        passwordHash: hashPassword(password),
        role,
        partnerId: role === "PARTNER" ? partner_id ?? null : null,
      })
      .returning({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        phone: users.phone,
        role: users.role,
        isActive: users.isActive,
      });

    if (role === "USER") {
      await tx.insert(wallets).values({ userId: u.id, balance: 0 });
    }

    await tx.insert(auditLogs).values({
      actorId: actor.id,
      actorRole: actor.role,
      action: `CREATE_USER_${role}`,
      targetType: "USER",
      targetId: u.id,
      metadata: JSON.stringify({ email: u.email, role }),
      ipAddress: c.req.header("x-forwarded-for") ?? null,
    });

    return u;
  });

  return c.json({ user: created }, 201);
});

const updateUserSchema = z.object({
  full_name: z.string().min(2).max(100).optional(),
  phone: z.string().min(8).max(20).optional(),
  is_active: z.boolean().optional(),
});

adminRoutes.patch("/users/:id", async (c) => {
  const actor = c.get("actor" as never) as { id: string; role: "ADMIN" | "SUPERADMIN" };
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Payload tidak valid" }, 400);

  const updates: Partial<typeof users.$inferInsert> = {};
  if (parsed.data.full_name !== undefined) updates.fullName = parsed.data.full_name;
  if (parsed.data.phone !== undefined) updates.phone = parsed.data.phone;
  if (parsed.data.is_active !== undefined) updates.isActive = parsed.data.is_active;

  const [updated] = await db
    .update(users)
    .set(updates)
    .where(eq(users.id, id))
    .returning({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      phone: users.phone,
      role: users.role,
      isActive: users.isActive,
    });

  if (!updated) return c.json({ error: "User tidak ditemukan" }, 404);

  await db.insert(auditLogs).values({
    actorId: actor.id,
    actorRole: actor.role,
    action: "UPDATE_USER",
    targetType: "USER",
    targetId: id,
    metadata: JSON.stringify(updates),
    ipAddress: c.req.header("x-forwarded-for") ?? null,
  });

  return c.json({ user: updated });
});

adminRoutes.delete("/users/:id", async (c) => {
  const actor = c.get("actor" as never) as { id: string; role: "ADMIN" | "SUPERADMIN" };
  const id = c.req.param("id");
  if (id === actor.id) {
    return c.json({ error: "Tidak dapat menghapus akun sendiri" }, 400);
  }

  const [deactivated] = await db
    .update(users)
    .set({ isActive: false })
    .where(eq(users.id, id))
    .returning({ id: users.id });

  if (!deactivated) return c.json({ error: "User tidak ditemukan" }, 404);

  await db.insert(auditLogs).values({
    actorId: actor.id,
    actorRole: actor.role,
    action: "DEACTIVATE_USER",
    targetType: "USER",
    targetId: id,
    ipAddress: c.req.header("x-forwarded-for") ?? null,
  });

  return c.json({ id, isActive: false });
});
