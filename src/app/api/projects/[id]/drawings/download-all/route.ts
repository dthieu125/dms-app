import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import archiver from "archiver";
import { getCurrentUser } from "@/lib/auth";
import { err, unauthorized, forbidden, notFound } from "@/lib/apiResponse";
import { requireMember } from "@/lib/projectAuth";
import { getProjectInternalDir } from "@/lib/fileStorage";
import { prisma } from "@/lib/prisma";

interface Ctx {
  params: Promise<{ id: string }>;
}

// GET /api/projects/:id/drawings/download-all
// Streams a ZIP of the entire Internal/ directory for a project
export async function GET(_req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);
  if (isNaN(projectId)) return notFound("Project");

  if (!(await requireMember(projectId, user.userId))) return forbidden();

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { name: true },
  });
  if (!project) return notFound("Project");

  const internalDir = getProjectInternalDir(projectId);

  if (!fs.existsSync(internalDir)) {
    return err("No files found for this project", 404);
  }

  // Build ZIP in-memory using archiver then stream to response
  return new Promise<NextResponse>((resolve) => {
    const chunks: Buffer[] = [];
    const archive = archiver("zip", { zlib: { level: 6 } });

    archive.on("data", (chunk: Buffer) => chunks.push(chunk));

    archive.on("end", () => {
      const zipBuffer = Buffer.concat(chunks);
      const safeName = project.name.replace(/[^a-zA-Z0-9_-]/g, "_");
      const res = new NextResponse(zipBuffer, {
        status: 200,
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="${safeName}_Internal.zip"`,
          "Content-Length": String(zipBuffer.length),
        },
      });
      resolve(res);
    });

    archive.on("error", (archiveErr: Error) => {
      console.error("[download-all] Archive error:", archiveErr);
      resolve(
        new NextResponse(
          JSON.stringify({ success: false, message: "Failed to create archive" }),
          { status: 500, headers: { "Content-Type": "application/json" } }
        )
      );
    });

    // Add entire Internal/ directory to zip
    archive.directory(internalDir, "Internal");
    archive.finalize();
  });
}
