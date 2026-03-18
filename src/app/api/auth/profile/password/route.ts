import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ok, unauthorized, err } from "@/lib/apiResponse";

// PATCH /api/auth/profile/password — change own password
export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  let body: { currentPassword?: string; newPassword?: string };
  try {
    body = await req.json();
  } catch {
    return err("Invalid JSON");
  }

  const { currentPassword, newPassword } = body;
  if (!currentPassword || !newPassword) return err("currentPassword and newPassword are required");
  if (newPassword.length < 6) return err("New password must be at least 6 characters");
  if (newPassword.length > 200) return err("New password is too long");

  const dbUser = await prisma.user.findUnique({
    where: { id: user.userId },
    select: { passwordHash: true },
  });
  if (!dbUser) return unauthorized();

  const valid = await bcrypt.compare(currentPassword, dbUser.passwordHash);
  if (!valid) return err("Current password is incorrect");

  const newHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({
    where: { id: user.userId },
    data: { passwordHash: newHash },
  });

  return ok({ message: "Password changed successfully" });
}
