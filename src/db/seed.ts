import { eq } from "drizzle-orm";
import { db } from "./index";
import { users } from "./schema";
import { hashPassword } from "../lib/auth";

async function seed() {
  const email = process.env.SEED_SUPERADMIN_EMAIL ?? "superadmin@nayaka.id";
  const password = process.env.SEED_SUPERADMIN_PASSWORD ?? "NayakaSuper2026!";

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing.length > 0) {
    console.log("Superadmin already exists:", email);
    process.exit(0);
  }

  await db.insert(users).values({
    email,
    phone: "081100000001",
    fullName: "Superadmin Nayaka",
    passwordHash: hashPassword(password),
    role: "SUPERADMIN",
    twoFactorEnabled: false,
  });

  console.log("Seeded Superadmin:", email);
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
