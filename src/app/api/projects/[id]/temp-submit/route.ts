import { NextRequest } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, created, err, unauthorized, forbidden } from "@/lib/apiResponse";
import { requireEditor, requireMember } from "@/lib/projectAuth";
import { resolveTempDir } from "@/lib/fileStorage";

type Params = { params: Promise<{ id: string }> };

interface TempFileMeta {
  drawingName: string;
  optionType: string;
  revision: string;
  status: string;
  level: string;
  zone: string;
  filename: string;       // name on disk in temp folder
  originalFilename: string;
}

// ─── GET /api/projects/:id/temp-submit ───────────────────────────
// Returns pending temporary submissions.
// Admins see all; editors see only their own.
export async function GET(req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);

  if (!(await requireMember(projectId, user.userId))) return forbidden();

  // Check if admin
  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: user.userId } },
  });
  const isAdmin = membership?.role === "admin";

  const records = await prisma.temporarySubmission.findMany({
    where: {
      projectId,
      status: "pending",
      ...(isAdmin ? {} : { requestedById: user.userId }),
    },
    include: {
      requestedBy: { select: { id: true, name: true, email: true } },
    },
    orderBy: { requestedAt: "asc" },
  });

  return ok(records);
}

// ─── POST /api/projects/:id/temp-submit ──────────────────────────
// Editor creates a temporary submission (stages files for admin review)
// FormData fields:
//   packageName: string
//   fileCount:   string (number)
//   file_i:      File
//   drawingName_i, optionType_i, revision_i, status_i, level_i  (i = 0..fileCount-1)
export async function POST(req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);

  if (!(await requireEditor(projectId, user.userId))) return forbidden();

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return err("Invalid form data");
  }

  const packageName = (formData.get("packageName") as string | null)?.trim();
  const fileCount = Number(formData.get("fileCount") as string);

  if (!packageName) return err("packageName is required");
  if (isNaN(fileCount) || fileCount <= 0) return err("No files provided");

  // Create temp staging folder: projects/{id}/temp/{safePkg}_{timestamp}
  const safePkg = packageName.replace(/[^a-zA-Z0-9_\- ]/g, "_");
  const folderName = `${safePkg}_${Date.now()}`;
  const tempDir = resolveTempDir(projectId, folderName);
  await mkdir(tempDir, { recursive: true });

  const filesJson: TempFileMeta[] = [];

  for (let i = 0; i < fileCount; i++) {
    const file = formData.get(`file_${i}`) as File | null;
    if (!file) continue;

    const drawingName = ((formData.get(`drawingName_${i}`) as string | null)?.trim()) || file.name.replace(/\.[^.]+$/, "");
    const optionType = (formData.get(`optionType_${i}`) as string | null) ?? "elevation";
    const revision = ((formData.get(`revision_${i}`) as string | null)?.trim() ?? "A").toUpperCase();
    const status = (formData.get(`status_${i}`) as string | null) ?? "IFA";
    const level = ((formData.get(`level_${i}`) as string | null)?.trim()) ?? "";
    const zone = ((formData.get(`zone_${i}`) as string | null)?.trim()) ?? "";

    const ext = path.extname(file.name).toLowerCase() || ".pdf";
    const filename = `${i}${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(path.join(tempDir, filename), buffer);

    filesJson.push({ drawingName, optionType, revision, status, level, zone, filename, originalFilename: file.name });
  }

  if (filesJson.length === 0) return err("No valid files were provided");

  const record = await prisma.temporarySubmission.create({
    data: {
      projectId,
      packageName,
      requestedById: user.userId,
      status: "pending",
      filesJson: filesJson as object[],
      tempFolderPath: folderName,
    },
    include: {
      requestedBy: { select: { id: true, name: true, email: true } },
    },
  });

  // Notify all project admins about the new submission
  const admins = await prisma.projectMember.findMany({
    where: { projectId, role: "admin" },
    select: { userId: true },
  });
  if (admins.length > 0) {
    await prisma.notification.createMany({
      data: admins.map((a) => ({
        userId: a.userId,
        projectId,
        type: "temp_submit",
        message: `${record.requestedBy.name} queued "${packageName}" for review (${filesJson.length} file(s))`,
      })),
    });
  }

  return created(record);
}
