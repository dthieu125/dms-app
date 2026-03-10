import { NextRequest } from "next/server";
import { unlink } from "fs/promises";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, err, unauthorized, forbidden, notFound } from "@/lib/apiResponse";
import { requireEditor } from "@/lib/projectAuth";
import { absoluteFromRelative } from "@/lib/fileStorage";

type Params = { params: Promise<{ id: string; docId: string }> };

// DELETE /api/projects/:id/external/:docId
export async function DELETE(_req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id, docId } = await params;
  const projectId = Number(id);
  const docIdNum = Number(docId);
  if (isNaN(projectId) || isNaN(docIdNum)) return notFound("Document");

  if (!(await requireEditor(projectId, user.userId))) return forbidden();

  const doc = await prisma.externalDocument.findFirst({
    where: { id: docIdNum, projectId },
  });
  if (!doc) return notFound("Document");

  // Delete file from disk (best-effort)
  try {
    const absPath = absoluteFromRelative(doc.filePath);
    await unlink(absPath);
  } catch {
    // File may not exist; continue with DB deletion
  }

  await prisma.externalDocument.delete({ where: { id: docIdNum } });
  return ok({ deleted: true });
}
