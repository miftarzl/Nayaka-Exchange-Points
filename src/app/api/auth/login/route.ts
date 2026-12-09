import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { verifyPassword, createSession } from "@/lib/auth";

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

// shortcut: in-memory rate limit per IP; di produksi gunakan Redis untuk multi-instance
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") ?? "unknown";
  const now = Date.now();
  const record = loginAttempts.get(ip);

  if (record && record.resetAt > now && record.count >= MAX_ATTEMPTS) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan login. Coba lagi dalam 15 menit." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Email atau password tidak valid" }, { status: 400 });
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, parsed.data.email.toLowerCase()))
    .limit(1);

  if (!user || !user.isActive || !verifyPassword(parsed.data.password, user.passwordHash)) {
    const nextCount = record && record.resetAt > now ? record.count + 1 : 1;
    loginAttempts.set(ip, { count: nextCount, resetAt: now + WINDOW_MS });
    return NextResponse.json({ error: "Email atau password salah" }, { status: 401 });
  }

  if (!PORTAL_ALLOWED_ROLES[parsed.data.portal].includes(user.role)) {
    return NextResponse.json(
      { error: "Akun Anda tidak memiliki akses ke portal login ini." },
      { status: 403 }
    );
  }

  loginAttempts.delete(ip);
  await createSession(user.id, ip, req.headers.get("user-agent"));

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    },
  });
}
