import { NextRequest } from "next/server";
import { unlink } from "fs/promises";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, err, unauthorized, forbidden, notFound } from "@/lib/apiResponse";
import { requireEditor } from "@/lib/projectAuth";
import { absoluteFromRelative } from "@/lib/fileStorage";

type Params = { params: Promise<{ id: string; submissionId: string }> };

// PATCH /api/projects/:id/submissions/:submissionId
// Rename the drawing (updates drawingName)
export async function PATCH(req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id, submissionId } = await params;
  const projectId = Number(id);
  const subId = Number(submissionId);
  if (isNaN(projectId) || isNaN(subId)) return notFound("Submission");

  if (!(await requireEditor(projectId, user.userId))) return forbidden();

  const body = await req.json().catch(() => ({})) as { drawingName?: string };
  const newName = body.drawingName?.trim();
  if (!newName) return err("drawingName is required");

  const sub = await prisma.drawingSubmission.findFirst({
    where: { id: subId, projectId },
  });
  if (!sub) return notFound("Submission");

  // Check uniqueness: same projectId + new name + same revision
  const conflict = await prisma.drawingSubmission.findUnique({
    where: {
      projectId_drawingName_revision: {
        projectId,
        drawingName: newName,
        revision: sub.revision,
      },
    },
  });
  if (conflict && conflict.id !== subId) {
    return err(`A drawing named "${newName}" with revision ${sub.revision} already exists`, 409);
  }

  const updated = await prisma.drawingSubmission.update({
    where: { id: subId },
    data: { drawingName: newName },
    include: { submitter: { select: { id: true, name: true, email: true } } },
  });

  return ok(updated);
}

// DELETE /api/projects/:id/submissions/:submissionId
export async function DELETE(_req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id, submissionId } = await params;
  const projectId = Number(id);
  const subId = Number(submissionId);
  if (isNaN(projectId) || isNaN(subId)) return notFound("Submission");

  if (!(await requireEditor(projectId, user.userId))) return forbidden();

  const sub = await prisma.drawingSubmission.findFirst({
    where: { id: subId, projectId },
  });
  if (!sub) return notFound("Submission");

  // Delete file from disk (best-effort)
  try {
    const absPath = absoluteFromRelative(sub.filePath);
    await unlink(absPath);
  } catch {
    // File may not exist; continue
  }

  await prisma.drawingSubmission.delete({ where: { id: subId } });
  return ok({ deleted: true });
}
