import { NextRequest } from "next/server";
import { writeFile, mkdir, rm } from "fs/promises";
import { existsSync, readFileSync, createWriteStream } from "fs";
import path from "path";
import archiver from "archiver";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, err, unauthorized, forbidden, notFound } from "@/lib/apiResponse";
import { requireAdmin } from "@/lib/projectAuth";
import { resolveTempDir, resolvePackagesDir, resolveFilePaths, absoluteFromRelative } from "@/lib/fileStorage";
import { OptionType, DrawStatus } from "@/generated/prisma/client";

type Params = { params: Promise<{ id: string; reqId: string }> };

interface TempFileMeta {
  drawingName: string;
  optionType: string;
  revision: string;
  status: string;
  level: string;
  zone?: string;
  filename: string;
  originalFilename: string;
}

// ─── PATCH /api/projects/:id/temp-submit/:reqId ───────────────────
// Accepts FormData: action, rejectMessage (optional), rejectFile (optional File)
// approve: moves files to Internal, creates zip, adds history record
// reject:  zips files, adds history record as rejected, stores reject message/file
export async function PATCH(req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id, reqId } = await params;
  const projectId = Number(id);
  const requestId = Number(reqId);

  if (isNaN(projectId) || isNaN(requestId)) return notFound("Request");

  if (!(await requireAdmin(projectId, user.userId))) return forbidden();

  // Accept both JSON and FormData
  let action: string | undefined;
  let rejectMessage: string | undefined;
  let rejectFile: File | null = null;

  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const fd = await req.formData().catch(() => null);
    if (!fd) return err("Invalid form data");
    action = (fd.get("action") as string | null) ?? undefined;
    rejectMessage = (fd.get("rejectMessage") as string | null)?.trim() || undefined;
    rejectFile = fd.get("rejectFile") as File | null;
  } else {
    const body = await req.json().catch(() => ({})) as { action?: string; rejectMessage?: string };
    action = body.action;
    rejectMessage = body.rejectMessage?.trim() || undefined;
  }

  if (action !== "approve" && action !== "reject") {
    return err("action must be 'approve' or 'reject'");
  }

  const record = await prisma.temporarySubmission.findFirst({
    where: { id: requestId, projectId, status: "pending" },
    include: { requestedBy: { select: { id: true, name: true } } },
  });
  if (!record) return notFound("Request");

  const filesJson = record.filesJson as unknown as TempFileMeta[];
  const storageRoot = process.env.STORAGE_ROOT ?? "./storage";
  const tempFolderAbs = resolveTempDir(projectId, record.tempFolderPath);

  // Ensure packages directory exists
  const packagesDir = resolvePackagesDir(projectId);
  await mkdir(packagesDir, { recursive: true });

  const zipRelPath = `projects/${projectId}/packages/${requestId}.zip`;
  const zipAbsPath = absoluteFromRelative(zipRelPath);

  const submissionIds: number[] = [];
  const pkgFiles: { drawingName: string; revision: string; status: string; filename: string; overwrite: boolean }[] = [];

  if (action === "approve") {
    // ── Submit each file to Internal storage ──────────────────────
    for (const fileMeta of filesJson) {
      const fileAbsPath = path.join(tempFolderAbs, fileMeta.filename);
      if (!existsSync(fileAbsPath)) continue;

      const fileBuffer = readFileSync(fileAbsPath);
      const ext = path.extname(fileMeta.filename) || ".pdf";
      const needsLevel = !["elevation", "connection_detail"].includes(fileMeta.optionType);

      const { absolutePath: destPath, relativePath } = resolveFilePaths(
        projectId,
        fileMeta.drawingName,
        fileMeta.optionType,
        fileMeta.revision,
        fileMeta.status,
        needsLevel ? (fileMeta.level || null) : null,
        ext,
        needsLevel ? (fileMeta.zone || null) : null
      );

      await mkdir(path.dirname(destPath), { recursive: true });
      await writeFile(destPath, fileBuffer);

      // Upsert DrawingSubmission
      const existing = await prisma.drawingSubmission.findUnique({
        where: {
          projectId_drawingName_revision: {
            projectId,
            drawingName: fileMeta.drawingName,
            revision: fileMeta.revision,
          },
        },
      });

      let sub;
      if (existing) {
        sub = await prisma.drawingSubmission.update({
          where: { id: existing.id },
          data: {
            filePath: relativePath,
            status: fileMeta.status as DrawStatus,
            submittedBy: user.userId,
            submittedAt: new Date(),
          },
        });
        pkgFiles.push({ drawingName: fileMeta.drawingName, revision: fileMeta.revision, status: fileMeta.status, filename: fileMeta.originalFilename, overwrite: true });
      } else {
        sub = await prisma.drawingSubmission.create({
          data: {
            projectId,
            drawingName: fileMeta.drawingName,
            optionType: fileMeta.optionType as OptionType,
            revision: fileMeta.revision,
            level: needsLevel ? (fileMeta.level || null) : null,
            zone: needsLevel ? (fileMeta.zone || null) : null,
            status: fileMeta.status as DrawStatus,
            filePath: relativePath,
            originalFilename: fileMeta.originalFilename,
            submittedBy: user.userId,
          },
        });
        pkgFiles.push({ drawingName: fileMeta.drawingName, revision: fileMeta.revision, status: fileMeta.status, filename: fileMeta.originalFilename, overwrite: false });
      }
      submissionIds.push(sub.id);
    }
  } else {
    // reject — just record file metadata for history
    pkgFiles.push(...filesJson.map((f) => ({
      drawingName: f.drawingName,
      revision: f.revision,
      status: f.status,
      filename: f.originalFilename,
      overwrite: false,
    })));
  }

  // ── Zip the temp folder ──────────────────────────────────────────
  if (existsSync(tempFolderAbs)) {
    await new Promise<void>((resolve, reject) => {
      const output = createWriteStream(zipAbsPath);
      const archive = archiver("zip", { zlib: { level: 6 } });
      output.on("close", resolve);
      archive.on("error", reject);
      archive.pipe(output);
      archive.directory(tempFolderAbs, false);
      archive.finalize();
    });
  }

  // ── Save reject file (if provided) ───────────────────────────────
  let savedRejectFilePath: string | null = null;
  let savedRejectFilename: string | null = null;
  if (action === "reject" && rejectFile && rejectFile.size > 0) {
    const ext = path.extname(rejectFile.name) || ".pdf";
    savedRejectFilename = rejectFile.name;
    savedRejectFilePath = `projects/${projectId}/packages/reject_${requestId}${ext}`;
    const absRejectPath = absoluteFromRelative(savedRejectFilePath);
    await mkdir(path.dirname(absRejectPath), { recursive: true });
    await writeFile(absRejectPath, Buffer.from(await rejectFile.arrayBuffer()));
  }

  // ── Create submit history record ─────────────────────────────────
  const pkg = await prisma.submitPackage.create({
    data: {
      projectId,
      packageName: record.packageName,
      status: action === "approve" ? "submitted" : "rejected",
      submittedById: user.userId,
      requestedById: record.requestedById,
      filesJson: pkgFiles,
      submissionIds,
      zipRelPath,
      rejectMessage: action === "reject" ? (rejectMessage ?? null) : null,
      rejectFilePath: savedRejectFilePath,
      rejectFilename: savedRejectFilename,
    },
    include: {
      submittedBy: { select: { id: true, name: true } },
      requestedBy: { select: { id: true, name: true } },
    },
  });

  // ── Update temp submission status ────────────────────────────────
  await prisma.temporarySubmission.update({
    where: { id: requestId },
    data: {
      status: action === "approve" ? "approved" : "rejected",
      processedById: user.userId,
      processedAt: new Date(),
    },
  });

  // ── Notify the requester ─────────────────────────────────────────
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { name: true } });
  await prisma.notification.create({
    data: {
      userId: record.requestedById,
      projectId,
      type: action === "approve" ? "submit_approved" : "submit_rejected",
      message: action === "approve"
        ? `Your submission "${record.packageName}" has been approved and added to Internal.`
        : `Your submission "${record.packageName}" was rejected (Re-work) in project "${project?.name ?? projectId}".`,
    },
  });

  // ── Clean up temp folder ─────────────────────────────────────────
  try {
    await rm(tempFolderAbs, { recursive: true, force: true });
  } catch {
    // Best-effort cleanup; do not fail the request
  }

  return ok(pkg);
}

// ─── DELETE /api/projects/:id/temp-submit/:reqId ───────────────────
// Allows the requester (or admin) to cancel a pending request
export async function DELETE(_req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id, reqId } = await params;
  const projectId = Number(id);
  const requestId = Number(reqId);

  if (isNaN(projectId) || isNaN(requestId)) return notFound("Request");

  const record = await prisma.temporarySubmission.findFirst({
    where: { id: requestId, projectId, status: "pending" },
  });
  if (!record) return notFound("Request");

  // Only the requester or an admin can cancel
  const isOwner = record.requestedById === user.userId;
  if (!isOwner && !(await requireAdmin(projectId, user.userId))) return forbidden();

  // Delete temp folder
  try {
    const tempFolderAbs = resolveTempDir(projectId, record.tempFolderPath);
    await rm(tempFolderAbs, { recursive: true, force: true });
  } catch { /* best-effort */ }

  await prisma.temporarySubmission.delete({ where: { id: requestId } });
  return ok({ deleted: true });
}
