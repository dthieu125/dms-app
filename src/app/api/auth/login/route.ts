import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { signToken, buildAuthCookie } from "@/lib/auth";
import { err } from "@/lib/apiResponse";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, password } = body as { email?: string; password?: string };

    if (!email || !password) {
      return err("email and password are required");
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return err("Invalid credentials", 401);
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return err("Invalid credentials", 401);
    }

    const token = await signToken({ userId: user.id, email: user.email, name: user.name });

    const res = NextResponse.json(
      { success: true, data: { user: { userId: user.id, name: user.name, email: user.email }, token } },
      { status: 200 }
    );
    res.headers.set("Set-Cookie", buildAuthCookie(token));
    return res;
  } catch (e) {
    console.error("[POST /api/auth/login]", e);
    return err("Internal server error", 500);
  }
}
