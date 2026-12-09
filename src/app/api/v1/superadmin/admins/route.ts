import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { users, auditLogs } from "@/db/schema";
import { getCurrentUser, hashPassword } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";

const createAdminSchema = z.object({
  full_name: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().min(8).max(20),
  password: z.string().min(8),
});

export async function POST(req: NextRequest) {
  const actor = await getCurrentUser();
  if (!actor || !hasPermission(actor.role, "superadmin:admins_create")) {
    return NextResponse.json(
      { error: "Forbidden: hanya Superadmin yang dapat membuat akun Admin" },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = createAdminSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Payload tidak valid", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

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
      ipAddress: req.headers.get("x-forwarded-for") ?? null,
    });

    return [newAdmin];
  });

  return NextResponse.json({ admin: created }, { status: 201 });
}
