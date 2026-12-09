import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import { eq, and, desc } from "drizzle-orm";
import { db } from "@/db";
import { users, auditLogs } from "@/db/schema";
import { getUserFromSessionToken, hashPassword, SESSION_COOKIE } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";

export const superadminRoutes = new Hono();

superadminRoutes.use("/*", async (c, next) => {
  const actor = await getUserFromSessionToken(getCookie(c, SESSION_COOKIE));
  if (!actor || !hasPermission(actor.role, "superadmin:admins_create")) {
    return c.json(
      { error: "Forbidden: hanya Superadmin yang memiliki akses" },
      403
    );
  }
  c.set("actor" as never, actor as never);
  await next();
});

superadminRoutes.get("/admins", async (c) => {
  const list = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      phone: users.phone,
      twoFactorEnabled: users.twoFactorEnabled,
      isActive: users.isActive,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.role, "ADMIN"))
    .orderBy(desc(users.createdAt));

  return c.json({ admins: list });
});

const createAdminSchema = z.object({
  full_name: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().min(8).max(20),
  password: z.string().min(8),
});

superadminRoutes.post("/admins", async (c) => {
  const actor = c.get("actor" as never) as { id: string; role: "SUPERADMIN" };
  const body = await c.req.json().catch(() => null);
  const parsed = createAdminSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Payload tidak valid" }, 400);

  const { full_name, email, phone, password } = parsed.data;
  const passwordHash = hashPassword(password);

  const [created] = await db.transaction(async (tx) => {
    const [newAdmin] = await tx
      .insert(users)
      .values({
        fullName: full_name,
        email: email.toLowerCase(),
        phone,
        passwordHash,
        role: "ADMIN",
        twoFactorEnabled: false,
      })
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        phone: users.phone,
        role: users.role,
        isActive: users.isActive,
      });

    await tx.insert(auditLogs).values({
      actorId: actor.id,
      actorRole: actor.role,
      action: "CREATE_ADMIN",
      targetType: "USER",
      targetId: newAdmin.id,
      metadata: JSON.stringify({ email: newAdmin.email }),
      ipAddress: c.req.header("x-forwarded-for") ?? null,
    });

    return [newAdmin];
  });

  return c.json({ admin: created }, 201);
});

const updateAdminSchema = z.object({
  full_name: z.string().min(2).max(100).optional(),
  phone: z.string().min(8).max(20).optional(),
  is_active: z.boolean().optional(),
});

superadminRoutes.patch("/admins/:id", async (c) => {
  const actor = c.get("actor" as never) as { id: string; role: "SUPERADMIN" };
  const id = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = updateAdminSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: "Payload tidak valid" }, 400);

  const updates: Partial<typeof users.$inferInsert> = {};
  if (parsed.data.full_name !== undefined) updates.fullName = parsed.data.full_name;
  if (parsed.data.phone !== undefined) updates.phone = parsed.data.phone;
  if (parsed.data.is_active !== undefined) updates.isActive = parsed.data.is_active;

  const [updated] = await db
    .update(users)
    .set(updates)
    .where(and(eq(users.id, id), eq(users.role, "ADMIN")))
    .returning({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      phone: users.phone,
      isActive: users.isActive,
    });

  if (!updated) return c.json({ error: "Admin tidak ditemukan" }, 404);

  await db.insert(auditLogs).values({
    actorId: actor.id,
    actorRole: actor.role,
    action: "UPDATE_ADMIN",
    targetType: "USER",
    targetId: id,
    metadata: JSON.stringify(updates),
    ipAddress: c.req.header("x-forwarded-for") ?? null,
  });

  return c.json({ admin: updated });
});

superadminRoutes.delete("/admins/:id", async (c) => {
  const actor = c.get("actor" as never) as { id: string; role: "SUPERADMIN" };
  const id = c.req.param("id");

  const [deactivated] = await db
    .update(users)
    .set({ isActive: false })
    .where(and(eq(users.id, id), eq(users.role, "ADMIN")))
    .returning({ id: users.id });

  if (!deactivated) return c.json({ error: "Admin tidak ditemukan" }, 404);

  await db.insert(auditLogs).values({
    actorId: actor.id,
    actorRole: actor.role,
    action: "DEACTIVATE_ADMIN",
    targetType: "USER",
    targetId: id,
    ipAddress: c.req.header("x-forwarded-for") ?? null,
  });

  return c.json({ id, isActive: false });
});

superadminRoutes.get("/audit-logs", async (c) => {
  const logs = await db
    .select({
      id: auditLogs.id,
      actorRole: auditLogs.actorRole,
      action: auditLogs.action,
      targetType: auditLogs.targetType,
      targetId: auditLogs.targetId,
      ipAddress: auditLogs.ipAddress,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(50);

  return c.json({ logs });
});
