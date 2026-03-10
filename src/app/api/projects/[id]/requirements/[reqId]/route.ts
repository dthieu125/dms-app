import { NextRequest } from "next/server";
import { unlink } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, unauthorized, forbidden, notFound } from "@/lib/apiResponse";
import { requireMember, requireAdmin } from "@/lib/projectAuth";

type Params = { params: Promise<{ id: string; reqId: string }> };

// ─── DELETE /api/projects/:id/requirements/:reqId ─────────────────
export async function DELETE(_req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id, reqId } = await params;
  const projectId = Number(id);
  const requirementId = Number(reqId);

  if (!(await requireAdmin(projectId, user.userId))) return forbidden();

  const req = await prisma.projectRequirement.findFirst({
    where: { id: requirementId, projectId },
  });
  if (!req) return notFound("Requirement");

  const storageRoot = process.env.STORAGE_ROOT ?? "./storage";
  const absolutePath = path.resolve(process.cwd(), storageRoot, req.filePath);
  try {
    await unlink(absolutePath);
  } catch {
    // File may already be missing — continue with DB deletion
  }

  await prisma.projectRequirement.delete({ where: { id: requirementId } });
  return ok({ message: "Deleted" });
}
