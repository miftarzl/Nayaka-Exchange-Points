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
import { sendRegisterOtpEmail, sendResetPasswordOtpEmail } from "@/lib/mailer";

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

  const isSecureCookie =
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === "true"
      : process.env.NODE_ENV === "production";

  setCookie(c, SESSION_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: "Lax",
    secure: isSecureCookie,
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
  try {
    await sendRegisterOtpEmail(normalizedEmail, otp);
  } catch (error) {
    const mailError =
      error && typeof error === "object"
        ? (error as { code?: unknown; command?: unknown; responseCode?: unknown })
        : {};
    console.error("[MAIL] Gagal mengirim OTP pendaftaran", {
      reason: error instanceof Error ? error.message : "Unknown email delivery error",
      code: mailError.code,
      command: mailError.command,
      responseCode: mailError.responseCode,
    });
    return c.json(
      { error: "Email OTP gagal dikirim. Silakan coba lagi beberapa saat." },
      503
    );
  }

  registerOtpStore.set(normalizedEmail, {
    otp,
    expiresAt: Date.now() + 5 * 60 * 1000,
  });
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

  const isSecureCookie =
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === "true"
      : process.env.NODE_ENV === "production";

  setCookie(c, SESSION_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: "Lax",
    secure: isSecureCookie,
    path: "/",
    expires: expiresAt,
  });

  return c.json({ user: created }, 201);
});

// --- Reset Password Khusus USER (Email -> OTP -> Current PW + New PW + Confirm) ---
const resetOtpStore = new Map<string, { otp: string; expiresAt: number }>();
const resetTokenStore = new Map<string, { email: string; expiresAt: number }>();

authRoutes.post("/reset-password/request-otp", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = z.object({ email: z.string().email() }).safeParse(body);
  if (!parsed.success) return c.json({ error: "Email tidak valid" }, 400);

  const normalizedEmail = parsed.data.email.toLowerCase();
  const [user] = await db
    .select({ id: users.id, role: users.role, isActive: users.isActive })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (!user || !user.isActive || user.role !== "USER") {
    return c.json(
      { error: "Akun USER dengan email tersebut tidak ditemukan" },
      404
    );
  }

  const otp = String(crypto.randomInt(100000, 999999));
  try {
    await sendResetPasswordOtpEmail(normalizedEmail, otp);
  } catch (error) {
    const mailError =
      error && typeof error === "object"
        ? (error as { code?: unknown; command?: unknown; responseCode?: unknown })
        : {};
    console.error("[MAIL] Gagal mengirim OTP reset password", {
      reason: error instanceof Error ? error.message : "Unknown email delivery error",
      code: mailError.code,
      command: mailError.command,
      responseCode: mailError.responseCode,
    });
    return c.json(
      { error: "Email OTP gagal dikirim. Silakan coba lagi beberapa saat." },
      503
    );
  }

  resetOtpStore.set(normalizedEmail, {
    otp,
    expiresAt: Date.now() + 5 * 60 * 1000,
  });
  return c.json({ message: "Kode OTP dikirim ke email (berlaku 5 menit)" });
});

authRoutes.post("/reset-password/verify-otp", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = z
    .object({ email: z.string().email(), otp: z.string().length(6) })
    .safeParse(body);
  if (!parsed.success) return c.json({ error: "Email atau OTP tidak valid" }, 400);

  const normalizedEmail = parsed.data.email.toLowerCase();
  const stored = resetOtpStore.get(normalizedEmail);
  if (!stored || stored.expiresAt < Date.now() || stored.otp !== parsed.data.otp) {
    return c.json({ error: "Kode OTP salah atau sudah kedaluwarsa" }, 400);
  }

  resetOtpStore.delete(normalizedEmail);
  const resetToken = crypto.randomBytes(24).toString("hex");
  resetTokenStore.set(resetToken, {
    email: normalizedEmail,
    expiresAt: Date.now() + 10 * 60 * 1000,
  });

  return c.json({ reset_token: resetToken });
});

const confirmResetSchema = z.object({
  reset_token: z.string().min(10),
  current_password: z.string().min(6),
  new_password: z.string().min(8),
  confirm_password: z.string().min(8),
});

authRoutes.post("/reset-password/confirm", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = confirmResetSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "Data ganti password tidak valid (min. 8 karakter)" }, 400);
  }

  const { reset_token, current_password, new_password, confirm_password } = parsed.data;
  if (new_password !== confirm_password) {
    return c.json({ error: "Konfirmasi password baru tidak cocok" }, 400);
  }

  const tokenData = resetTokenStore.get(reset_token);
  if (!tokenData || tokenData.expiresAt < Date.now()) {
    return c.json({ error: "Sesi reset password sudah kedaluwarsa" }, 400);
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, tokenData.email))
    .limit(1);

  if (!user || user.role !== "USER") {
    return c.json({ error: "Akun tidak ditemukan" }, 404);
  }

  if (!verifyPassword(current_password, user.passwordHash)) {
    return c.json({ error: "Password saat ini (current password) salah" }, 401);
  }

  await db
    .update(users)
    .set({ passwordHash: hashPassword(new_password) })
    .where(eq(users.id, user.id));

  resetTokenStore.delete(reset_token);
  return c.json({ message: "Password berhasil diperbarui" });
});
