import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { sessions } from "@/db/schema";
import { hashToken } from "@/lib/auth";

export async function POST() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get("nayaka_session")?.value;

  if (rawToken) {
    await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(rawToken)));
    cookieStore.delete("nayaka_session");
  }

  return NextResponse.json({ message: "Logged out" });
}
