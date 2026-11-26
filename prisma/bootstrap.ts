/**
 * First-time setup for a REAL (production) database. Idempotent: safe to run again.
 *
 *   OWNER_EMAIL=you@example.com OWNER_NAME="Your Name" OWNER_PASSWORD="a-long-password" pnpm db:bootstrap
 *
 * Creates the kitchen branch customers order from, and your System Admin login. It does NOT add demo dishes or
 * test accounts (that is `db:seed`, for development only). Add your menu at /admin/catalog and your team at /admin/staff.
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { Role } from "@prisma/client";
import { db } from "../lib/db";

async function main() {
  const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const password = process.env.OWNER_PASSWORD;
  if (!email || !password) throw new Error("Set OWNER_EMAIL and OWNER_PASSWORD (and optionally OWNER_NAME).");
  if (password.length < 10) throw new Error("OWNER_PASSWORD must be at least 10 characters.");

  let branch = await db.branch.findFirst({ orderBy: { createdAt: "asc" } });
  if (!branch) {
    branch = await db.branch.create({
      data: {
        name: process.env.BRANCH_NAME?.trim() || "De-Foodies City Hub",
        address: process.env.BRANCH_ADDRESS?.trim() || "Lagos, Nigeria",
        phone: process.env.BRANCH_PHONE?.trim() || null,
        isActive: true,
      },
    });
    console.log(`Created branch "${branch.name}".`);
  } else {
    console.log(`Branch "${branch.name}" already exists, left as is.`);
  }

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    // Never overwrite an existing password here; use "Forgot password" for that.
    await db.user.update({ where: { id: existing.id }, data: { role: Role.SYSTEM_ADMIN, isActive: true } });
    console.log(`${email} already existed: now a System Admin (password unchanged).`);
  } else {
    await db.user.create({
      data: { email, name: process.env.OWNER_NAME?.trim() || "Owner", role: Role.SYSTEM_ADMIN, password: await bcrypt.hash(password, 10) },
    });
    console.log(`Created System Admin ${email}.`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
