import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getCurrentUser } from "@/lib/auth";
import { unauthorized, forbidden, notFound } from "@/lib/apiResponse";
import { requireMember } from "@/lib/projectAuth";
import { absoluteFromRelative } from "@/lib/fileStorage";
import { prisma } from "@/lib/prisma";

interface Ctx {
  params: Promise<{ projectId: string; filePath: string[] }>;
}

// GET /api/files/:projectId/[...filePath]
// Serves a protected file after checking project membership
export async function GET(_req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { projectId: projectIdStr, filePath: filePathParts } = await params;
  const projectId = Number(projectIdStr);
  if (isNaN(projectId)) return notFound("File");

  if (!(await requireMember(projectId, user.userId))) return forbidden();

  // Reconstruct the relative path scoped under the project
  const relativePath = path.join(
    "projects",
    String(projectId),
    ...filePathParts
  );

  // Resolve to absolute path and prevent path traversal
  const absolutePath = absoluteFromRelative(relativePath);
  const storageRoot = path.resolve(
    process.cwd(),
    process.env.STORAGE_ROOT ?? "./storage"
  );
  if (!absolutePath.startsWith(storageRoot)) {
    return forbidden();
  }

  if (!fs.existsSync(absolutePath)) {
    return notFound("File");
  }

  const fileBuffer = fs.readFileSync(absolutePath);
  const ext = path.extname(absolutePath).toLowerCase();

  const mimeTypes: Record<string, string> = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
  };

  const contentType = mimeTypes[ext] ?? "application/octet-stream";

  return new NextResponse(fileBuffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `inline; filename="${path.basename(absolutePath)}"`,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
