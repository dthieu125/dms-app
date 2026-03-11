import { NextRequest } from "next/server";
import { writeFile, unlink } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { created, err, ok, unauthorized, forbidden, notFound } from "@/lib/apiResponse";
import { requireEditor } from "@/lib/projectAuth";
import { resolveFilePaths, ensureDir } from "@/lib/fileStorage";
import { OptionType, DrawStatus } from "@/generated/prisma/client";

interface Ctx {
  params: Promise<{ id: string }>;
}

const VALID_OPTIONS = [
  "elevation",
  "marking_plan",
  "panel",
  "column",
  "connection_detail",
  "beam",
] as const;

const VALID_STATUS = ["IFA", "IFC"] as const;

// POST /api/projects/:id/drawings/submit
export async function POST(req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);
  if (isNaN(projectId)) return notFound("Project");

  if (!(await requireEditor(projectId, user.userId))) return forbidden();

  // Check project exists
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) return notFound("Project");

  // Parse FormData
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return err("Invalid form data");
  }

  const drawingName = (formData.get("drawingName") as string)?.trim();
  const optionType = (formData.get("optionType") as string)?.trim();
  const revision = (formData.get("revision") as string)?.trim();
  const level = (formData.get("level") as string)?.trim() || null;
  const zone = (formData.get("zone") as string)?.trim() || null;
  const status = (formData.get("status") as string)?.trim();
  const file = formData.get("file") as File | null;

  // ─── Validate inputs ───────────────────────────────────────────
  if (!drawingName) return err("drawingName is required");
  if (!optionType || !VALID_OPTIONS.includes(optionType as typeof VALID_OPTIONS[number])) {
    return err(`optionType must be one of: ${VALID_OPTIONS.join(", ")}`);
  }
  if (!revision) return err("revision is required");
  if (!VALID_STATUS.includes(status as typeof VALID_STATUS[number])) {
    return err("status must be IFA or IFC");
  }
  const REQUIRES_LEVEL = ["marking_plan", "panel", "column", "beam"];
  if (REQUIRES_LEVEL.includes(optionType) && !level) {
    return err("level is required for this option type");
  }
  if (!file) return err("file is required");

  const ALLOWED_EXTS = [".pdf", ".dwg", ".dxf"];
  const fileExt = path.extname(file.name).toLowerCase();
  if (!ALLOWED_EXTS.includes(fileExt)) {
    return err("Only PDF, DWG, and DXF files are accepted");
  }

  const overwrite = formData.get("overwrite") === "true";

  // Check duplicate — only conflict if same name + revision + same file extension
  const duplicate = await prisma.drawingSubmission.findFirst({
    where: {
      projectId,
      drawingName,
      revision,
      originalFilename: { endsWith: fileExt, mode: "insensitive" },
    },
  });
  if (duplicate && !overwrite) {
    return err(`Revision ${revision} for drawing "${drawingName}" already exists`, 409);
  }

  // ─── Resolve file paths ────────────────────────────────────────
  const { absolutePath, relativePath } = resolveFilePaths(
    projectId,
    drawingName,
    optionType,
    revision,
    status,
    optionType === "elevation" || optionType === "connection_detail" ? null : level,
    fileExt,
    zone
  );

  // ─── Save file to disk ─────────────────────────────────────────
  const dirPath = absolutePath.substring(0, Math.max(absolutePath.lastIndexOf("/"), absolutePath.lastIndexOf("\\")));
  ensureDir(dirPath);

  const fileBuffer = Buffer.from(await file.arrayBuffer());
  await writeFile(absolutePath, fileBuffer);

  // ─── Overwrite: update existing record + prune old backups ────
  if (duplicate && overwrite) {
    // Delete all other revisions for this drawingName (keep only this one + the duplicate becomes history)
    // Strategy: the duplicate record stays as the backup (1 backup), delete anything older
    const olderRecords = await prisma.drawingSubmission.findMany({
      where: {
        projectId,
        drawingName,
        NOT: { id: duplicate.id },
      },
      orderBy: { submittedAt: "desc" },
    });

    // Delete all older records from DB + disk
    for (const old of olderRecords) {
      try {
        const oldAbsolute = path.join(process.cwd(), "public", old.filePath.replace(/\\/g, path.sep).replace(/\//g, path.sep));
        await unlink(oldAbsolute);
      } catch {
        // File may already be missing — ignore
      }
    }
    if (olderRecords.length > 0) {
      await prisma.drawingSubmission.deleteMany({
        where: { id: { in: olderRecords.map((r) => r.id) } },
      });
    }

    // Update the duplicate record to point to new file
    const updated = await prisma.drawingSubmission.update({
      where: { id: duplicate.id },
      data: {
        filePath: relativePath,
        originalFilename: file.name,
        status: status as DrawStatus,
        submittedBy: user.userId,
        submittedAt: new Date(),
      },
      include: {
        submitter: { select: { id: true, name: true, email: true } },
      },
    });
    return ok(updated);
  }

  // ─── Insert into database ──────────────────────────────────────
  const submission = await prisma.drawingSubmission.create({
    data: {
      projectId,
      drawingName,
      optionType: optionType as OptionType,
      revision,
      level: optionType === "elevation" ? null : level,
      zone: zone || null,
      status: status as DrawStatus,
      filePath: relativePath,
      originalFilename: file.name,
      submittedBy: user.userId,
    },
    include: {
      submitter: { select: { id: true, name: true, email: true } },
    },
  });

  return created(submission);
}
