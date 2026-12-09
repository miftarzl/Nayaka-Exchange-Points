import { Hono } from "hono";
import { setCookie, deleteCookie, getCookie } from "hono/cookie";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, sessions } from "@/db/schema";
import {
  verifyPassword,
  createSessionRecord,
  hashToken,
  SESSION_COOKIE,
} from "@/lib/auth";

export const authRoutes = new Hono();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  portal: z.enum(["USER", "PARTNER", "ADMIN"]).default("USER"),
});

const PORTAL_ALLOWED_ROLES: Record<"USER" | "PARTNER" | "ADMIN", string[]> = {
  USER: ["USER"],
  PARTNER: ["PARTNER"],
  ADMIN: ["ADMIN", "SUPERADMIN"],
};

authRoutes.post("/login", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Email atau password tidak valid" }, 400);
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, parsed.data.email.toLowerCase()))
    .limit(1);

  if (
    !user ||
    !user.isActive ||
    !verifyPassword(parsed.data.password, user.passwordHash)
  ) {
    return c.json({ error: "Email atau password salah" }, 401);
  }

  if (!PORTAL_ALLOWED_ROLES[parsed.data.portal].includes(user.role)) {
    return c.json(
      { error: "Akun Anda tidak memiliki akses ke portal login ini." },
      403
    );
  }

  const { rawToken, expiresAt } = await createSessionRecord(
    user.id,
    c.req.header("x-forwarded-for") ?? null,
    c.req.header("user-agent") ?? null
  );

  setCookie(c, SESSION_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: "Lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });

  return c.json({
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    },
  });
});

authRoutes.post("/logout", async (c) => {
  const rawToken = getCookie(c, SESSION_COOKIE);
  if (rawToken) {
    await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(rawToken)));
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
  }
  return c.json({ message: "Logged out" });
});
