import { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { ok, unauthorized } from "@/lib/apiResponse";

// GET /api/auth/me — return current authenticated user info
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  return ok(user);
}
