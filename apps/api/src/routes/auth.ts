import crypto from "node:crypto";
import { Hono } from "hono";
import { setCookie, deleteCookie, getCookie } from "hono/cookie";
import { z } from "zod";
import { eq, or } from "drizzle-orm";
import { db } from "@/db";
import { users, sessions, wallets } from "@/db/schema";
import {
  hashPassword,
  verifyPassword,
  createSessionRecord,
  hashToken,
  getUserFromSessionToken,
  SESSION_COOKIE,
} from "@/lib/auth";
import { sendRegisterOtpEmail } from "@/lib/mailer";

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

authRoutes.get("/me", async (c) => {
  const user = await getUserFromSessionToken(getCookie(c, SESSION_COOKIE));
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  return c.json({ user });
});

authRoutes.post("/logout", async (c) => {
  const rawToken = getCookie(c, SESSION_COOKIE);
  if (rawToken) {
    await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(rawToken)));
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
  }
  return c.json({ message: "Logged out" });
});

// shortcut: in-memory OTP store (TTL 5 menit); di produksi gunakan Redis
const registerOtpStore = new Map<string, { otp: string; expiresAt: number }>();

const registerDetailsSchema = z.object({
  full_name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(8).max(20),
  password: z.string().min(8),
});

authRoutes.post("/register/request-otp", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = registerDetailsSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Lengkapi data pendaftaran dengan benar" }, 400);
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(or(eq(users.email, normalizedEmail), eq(users.phone, parsed.data.phone)))
    .limit(1);

  if (existing.length > 0) {
    return c.json({ error: "Email atau nomor HP sudah terdaftar" }, 409);
  }

  const otp = String(crypto.randomInt(100000, 999999));
  registerOtpStore.set(normalizedEmail, {
    otp,
    expiresAt: Date.now() + 5 * 60 * 1000, // Berlaku 5 menit
  });

  await sendRegisterOtpEmail(normalizedEmail, otp);
  return c.json({ message: "Kode OTP dikirim ke email (berlaku 5 menit)" });
});

const registerSchema = registerDetailsSchema.extend({
  otp: z.string().length(6),
});

authRoutes.post("/register", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Data registrasi atau OTP tidak valid" }, 400);
  }

  const { full_name, email, phone, password, otp } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  const storedOtp = registerOtpStore.get(normalizedEmail);
  if (!storedOtp || storedOtp.expiresAt < Date.now() || storedOtp.otp !== otp) {
    return c.json({ error: "Kode OTP salah atau sudah kedaluwarsa (maks 5 menit)" }, 400);
  }
  registerOtpStore.delete(normalizedEmail);

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(or(eq(users.email, normalizedEmail), eq(users.phone, phone)))
    .limit(1);

  if (existing.length > 0) {
    return c.json({ error: "Email atau nomor HP sudah terdaftar" }, 409);
  }

  const created = await db.transaction(async (tx) => {
    const [u] = await tx
      .insert(users)
      .values({
        fullName: full_name,
        email: normalizedEmail,
        phone,
        passwordHash: hashPassword(password),
        role: "USER",
      })
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
      });

    await tx.insert(wallets).values({ userId: u.id, balance: 0 });
    return u;
  });

  const { rawToken, expiresAt } = await createSessionRecord(
    created.id,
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

  return c.json({ user: created }, 201);
});
