import { prisma } from "@/lib/prisma";
import { jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { ok, err } from "@/lib/apiResponse";

const JWT_SECRET = new TextEncoder().encode(process.env.JWT_SECRET ?? "change-me-in-production");

export async function POST(req: Request) {
  try {
    const { token, password } = await req.json();
    if (!token || !password) return err("Token and password are required", 400);
    if (typeof password !== "string" || password.length < 6) return err("Password must be at least 6 characters", 400);
    if (password.length > 200) return err("Password too long", 400);

    // Verify the JWT
    let payload: { sub?: string; action?: string; ph?: string };
    try {
      const result = await jwtVerify(token, JWT_SECRET);
      payload = result.payload as typeof payload;
    } catch {
      return err("Reset link is invalid or has expired", 400);
    }

    if (payload.action !== "reset" || !payload.sub) {
      return err("Invalid reset token", 400);
    }

    const userId = Number(payload.sub);
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return err("User not found", 404);

    // Verify the password hash fingerprint hasn't changed (prevents token reuse after reset)
    if (user.passwordHash.slice(-8) !== payload.ph) {
      return err("This reset link has already been used. Please request a new one.", 400);
    }

    const newHash = await bcrypt.hash(password, 10);
    await prisma.user.update({ where: { id: userId }, data: { passwordHash: newHash } });

    return ok({ message: "Password updated successfully. You can now log in." });
  } catch (err_) {
    console.error("reset-password error:", err_);
    return err("Internal server error", 500);
  }
}
