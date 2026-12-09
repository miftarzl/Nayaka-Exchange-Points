import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import { db } from "@/db";
import { users, auditLogs } from "@/db/schema";
import { getUserFromSessionToken, hashPassword, SESSION_COOKIE } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";

export const superadminRoutes = new Hono();

const createAdminSchema = z.object({
  full_name: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().min(8).max(20),
  password: z.string().min(8),
});

superadminRoutes.post("/admins", async (c) => {
  const actor = await getUserFromSessionToken(getCookie(c, SESSION_COOKIE));
  if (!actor || !hasPermission(actor.role, "superadmin:admins_create")) {
    return c.json(
      { error: "Forbidden: hanya Superadmin yang dapat membuat akun Admin" },
      403
    );
  }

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
        role: users.role,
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
