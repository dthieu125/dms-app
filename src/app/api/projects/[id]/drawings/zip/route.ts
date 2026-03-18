import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import archiver from "archiver";
import { getCurrentUser } from "@/lib/auth";
import { err, unauthorized, forbidden, notFound } from "@/lib/apiResponse";
import { requireMember } from "@/lib/projectAuth";
import { absoluteFromRelative } from "@/lib/fileStorage";
import { prisma } from "@/lib/prisma";
import { OptionType } from "@/generated/prisma/client";

interface Ctx {
  params: Promise<{ id: string }>;
}

// GET /api/projects/:id/drawings/zip?optionType=panel&level=L1&zone=Z1&label=Panel+L1
// Returns a ZIP of all latest-revision submissions matching the filters
export async function GET(req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);
  if (isNaN(projectId)) return notFound("Project");

  if (!(await requireMember(projectId, user.userId))) return forbidden();

  const { searchParams } = req.nextUrl;
  const optionType = searchParams.get("optionType") ?? undefined;
  const level = searchParams.get("level") ?? undefined;
  const zone = searchParams.get("zone") ?? undefined;
  const label = (searchParams.get("label") ?? optionType ?? "Drawings").trim();

  if (!optionType) return err("optionType is required");

  // Validate optionType is a valid enum value
  const validOptionTypes = Object.values(OptionType) as string[];
  if (!validOptionTypes.includes(optionType)) return err("Invalid optionType", 400);

  const submissions = await prisma.drawingSubmission.findMany({
    where: {
      projectId,
      optionType: optionType as OptionType,
      ...(level !== undefined ? { level } : {}),
      ...(zone !== undefined ? { zone } : {}),
    },
    orderBy: [{ drawingName: "asc" }, { revision: "desc" }],
  });

  if (submissions.length === 0) return err("No drawings found for the specified filters", 404);

  // Deduplicate: keep only latest revision per drawing name
  const seen = new Map<string, typeof submissions[0]>();
  for (const sub of submissions) {
    if (!seen.has(sub.drawingName)) seen.set(sub.drawingName, sub);
  }
  const latest = [...seen.values()];

  return new Promise<NextResponse>((resolve) => {
    const chunks: Buffer[] = [];
    const archive = archiver("zip", { zlib: { level: 6 } });

    archive.on("data", (chunk: Buffer) => chunks.push(chunk));

    archive.on("end", () => {
      const zipBuffer = Buffer.concat(chunks);
      const safeName = label.replace(/[^a-zA-Z0-9_\- ]/g, "_");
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
      console.error("[zip] Archive error:", archiveErr);
      resolve(
        new NextResponse(
          JSON.stringify({ success: false, message: "Failed to create archive" }),
          { status: 500, headers: { "Content-Type": "application/json" } }
        )
      );
    });

    let hasFiles = false;
    for (const sub of latest) {
      const absolutePath = absoluteFromRelative(sub.filePath);
      if (!fs.existsSync(absolutePath)) continue;
      const entryName = sub.originalFilename ?? path.basename(sub.filePath);
      archive.file(absolutePath, { name: entryName });
      hasFiles = true;
    }

    if (!hasFiles) {
      resolve(err("No files found on disk", 404));
      return;
    }

    archive.finalize();
  });
}
