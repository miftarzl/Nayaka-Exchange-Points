import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq, or } from "drizzle-orm";
import { db } from "@/db";
import { users, wallets } from "@/db/schema";
import { hashPassword, createSession } from "@/lib/auth";

const registerSchema = z.object({
  full_name: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().min(8).max(20),
  password: z.string().min(8),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data registrasi tidak valid", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { full_name, email, phone, password } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(or(eq(users.email, normalizedEmail), eq(users.phone, phone)))
    .limit(1);

  if (existing.length > 0) {
    return NextResponse.json(
      { error: "Email atau nomor HP sudah terdaftar" },
      { status: 409 }
    );
  }

  const passwordHash = hashPassword(password);
  const createdUser = await db.transaction(async (tx) => {
    const [newUser] = await tx
      .insert(users)
      .values({
        fullName: full_name,
        email: normalizedEmail,
        phone,
        passwordHash,
        role: "USER",
      })
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
      });

    await tx.insert(wallets).values({
      userId: newUser.id,
      balance: 0,
    });

    return newUser;
  });

  await createSession(
    createdUser.id,
    req.headers.get("x-forwarded-for"),
    req.headers.get("user-agent")
  );

  return NextResponse.json({ user: createdUser }, { status: 201 });
}
