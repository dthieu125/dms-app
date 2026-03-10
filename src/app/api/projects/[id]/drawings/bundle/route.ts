import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import archiver from "archiver";
import { getCurrentUser } from "@/lib/auth";
import { err, unauthorized, forbidden, notFound } from "@/lib/apiResponse";
import { requireMember } from "@/lib/projectAuth";
import { absoluteFromRelative } from "@/lib/fileStorage";
import { prisma } from "@/lib/prisma";

interface Ctx {
  params: Promise<{ id: string }>;
}

// GET /api/projects/:id/drawings/bundle?ids=1,2,3&name=PackageName
// Returns a ZIP of the specified submission IDs
export async function GET(req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);
  if (isNaN(projectId)) return notFound("Project");

  if (!(await requireMember(projectId, user.userId))) return forbidden();

  const idsParam = req.nextUrl.searchParams.get("ids") ?? "";
  const packageName = (req.nextUrl.searchParams.get("name") ?? "Submit_Package").trim();

  const ids = idsParam
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => !isNaN(n) && n > 0);

  if (ids.length === 0) return err("No submission IDs provided");

  // Fetch submissions belonging to this project
  const submissions = await prisma.drawingSubmission.findMany({
    where: { id: { in: ids }, projectId },
  });

  if (submissions.length === 0) return err("No valid submissions found", 404);

  // Build ZIP
  return new Promise<NextResponse>((resolve) => {
    const chunks: Buffer[] = [];
    const archive = archiver("zip", { zlib: { level: 6 } });

    archive.on("data", (chunk: Buffer) => chunks.push(chunk));

    archive.on("end", () => {
      const zipBuffer = Buffer.concat(chunks);
      const safeName = packageName.replace(/[^a-zA-Z0-9_\- ]/g, "_");
      resolve(
        new NextResponse(zipBuffer, {
          status: 200,
          headers: {
            "Content-Type": "application/zip",
            "Content-Disposition": `attachment; filename="${safeName}.zip"`,
            "Content-Length": String(zipBuffer.length),
          },
        })
      );
    });

    archive.on("error", (archiveErr: Error) => {
      console.error("[bundle] Archive error:", archiveErr);
      resolve(
        new NextResponse(
          JSON.stringify({ success: false, message: "Failed to create archive" }),
          { status: 500, headers: { "Content-Type": "application/json" } }
        )
      );
    });

    // Add each file to the zip, preserving relative paths within the package
    for (const sub of submissions) {
      const absolutePath = absoluteFromRelative(sub.filePath);
      if (!fs.existsSync(absolutePath)) continue;
      // Use original filename (or derive from filePath) as the zip entry name
      const entryName =
        sub.originalFilename ?? path.basename(sub.filePath);
      archive.file(absolutePath, { name: entryName });
    }

    archive.finalize();
  });
}
