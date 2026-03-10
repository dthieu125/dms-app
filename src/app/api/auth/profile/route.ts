import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, signToken, buildAuthCookie } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ok, unauthorized, err } from "@/lib/apiResponse";

// GET /api/auth/profile — current user with project memberships
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const dbUser = await prisma.user.findUnique({
    where: { id: user.userId },
    select: {
      id: true,
      name: true,
      email: true,
      createdAt: true,
      projectMemberships: {
        select: {
          id: true,
          role: true,
          assignedAt: true,
          project: {
            select: {
              id: true,
              name: true,
              description: true,
              customer: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { assignedAt: "desc" },
      },
    },
  });

  if (!dbUser) return unauthorized();

  const { projectMemberships, ...rest } = dbUser;
  return ok({ ...rest, memberships: projectMemberships });
}

// PATCH /api/auth/profile — update display name only
export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const body = await req.json() as { name?: string };
  const newName = body.name?.trim();
  if (!newName) return err("name is required");
  if (newName.length > 100) return err("Name must be 100 characters or fewer");

  const updated = await prisma.user.update({
    where: { id: user.userId },
    data: { name: newName },
    select: { id: true, name: true, email: true },
  });

  // Re-issue JWT so the new name is reflected in the cookie
  const token = await signToken({ userId: updated.id, email: updated.email, name: updated.name });
  const res = NextResponse.json({ success: true, data: updated }, { status: 200 });
  res.headers.set("Set-Cookie", buildAuthCookie(token));
  return res;
}
