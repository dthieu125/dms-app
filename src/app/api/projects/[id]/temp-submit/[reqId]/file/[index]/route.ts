import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { unauthorized, forbidden, notFound, err } from "@/lib/apiResponse";
import { requireMember } from "@/lib/projectAuth";
import { resolveTempDir } from "@/lib/fileStorage";

type Params = { params: Promise<{ id: string; reqId: string; index: string }> };

// GET /api/projects/:id/temp-submit/:reqId/file/:index
// Serves a staged temp file for preview (members only)
export async function GET(_req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id, reqId, index } = await params;
  const projectId = Number(id);

  if (!(await requireMember(projectId, user.userId))) return forbidden();

  const record = await prisma.temporarySubmission.findUnique({
    where: { id: Number(reqId) },
  });

  if (!record || record.projectId !== projectId) return notFound("Submission not found");

  const filesJson = record.filesJson as { filename: string; originalFilename: string }[];
  const fileIndex = Number(index);

  if (isNaN(fileIndex) || fileIndex < 0 || fileIndex >= filesJson.length) {
    return err("Invalid file index", 400);
  }

  const fileMeta = filesJson[fileIndex];
  // Security: only allow safe filenames (no path traversal)
  const safeFilename = path.basename(fileMeta.filename);
  const filePath = path.join(resolveTempDir(projectId, record.tempFolderPath), safeFilename);

  let buffer: Buffer;
  try {
    buffer = await readFile(filePath);
  } catch {
    return notFound("File not found on disk");
  }

  const ext = path.extname(safeFilename).toLowerCase();
  const contentType = ext === ".pdf"
    ? "application/pdf"
    : [".png", ".jpg", ".jpeg"].includes(ext)
      ? `image/${ext.slice(1)}`
      : "application/octet-stream";

  const displayName = encodeURIComponent(fileMeta.originalFilename || safeFilename);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":        contentType,
      "Content-Disposition": `inline; filename*=UTF-8''${displayName}`,
      "Cache-Control":       "private, no-store",
    },
  });
}
