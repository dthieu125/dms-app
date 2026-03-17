import { NextRequest } from "next/server";
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, unauthorized, forbidden, notFound } from "@/lib/apiResponse";

const storageRoot = () => process.env.STORAGE_ROOT ?? "./storage";

type Ctx = { params: Promise<{ docId: string }> };

// DELETE /api/documents/[docId] — uploader or admin only
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { docId } = await params;
  const id = parseInt(docId, 10);
  if (isNaN(id)) return notFound();

  const doc = await prisma.generalDocument.findUnique({ where: { id } });
  if (!doc) return notFound();

  if (doc.uploadedBy !== user.userId) {
    return forbidden();
  }

  // Delete from disk (best-effort)
  try {
    const abs = path.resolve(process.cwd(), storageRoot(), doc.filePath);
    if (fs.existsSync(abs)) fs.unlinkSync(abs);
  } catch {
    // ignore
  }

  await prisma.generalDocument.delete({ where: { id } });

  return ok({ deleted: id });
}
