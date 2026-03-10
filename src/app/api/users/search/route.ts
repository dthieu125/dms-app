import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, err, unauthorized, notFound } from "@/lib/apiResponse";

// GET /api/users/search?email=xxx — search user by email (for member invite)
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const email = req.nextUrl.searchParams.get("email")?.trim();
  if (!email) return err("email query param is required");

  const found = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true },
  });

  if (!found) return notFound("User");
  return ok(found);
}
