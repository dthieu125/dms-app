import { NextRequest } from "next/server";
import { unlink } from "fs/promises";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, err, unauthorized, forbidden, notFound } from "@/lib/apiResponse";
import { requireMember, requireEditor } from "@/lib/projectAuth";
import { absoluteFromRelative } from "@/lib/fileStorage";

interface Ctx {
  params: Promise<{ id: string }>;
}

// GET /api/projects/:id/drawings
// Default: returns the latest revision per drawing (Dashboard view)
// ?all=true: returns all submissions ordered by submittedAt desc (Internal tab)
export async function GET(req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);
  if (isNaN(projectId)) return notFound("Project");

  if (!(await requireMember(projectId, user.userId))) return forbidden();

  const allFlag = req.nextUrl.searchParams.get("all") === "true";

  const allSubmissions = await prisma.drawingSubmission.findMany({
    where: { projectId },
    include: {
      submitter: { select: { id: true, name: true, email: true } },
    },
    orderBy: [{ submittedAt: "desc" }],
  });

  if (allFlag) {
    return ok(allSubmissions);
  }

  // Deduplicate: keep first occurrence (latest) per drawingName
  const seen = new Set<string>();
  const latestPerDrawing = allSubmissions.filter((s: typeof allSubmissions[number]) => {
    if (seen.has(s.drawingName)) return false;
    seen.add(s.drawingName);
    return true;
  });

  return ok(latestPerDrawing);
}

// DELETE /api/projects/:id/drawings?optionType=panel&level=L1&zone=Zone1
// Bulk-deletes all drawings matching the given optionType+level+zone filter.
const VALID_OPTION_TYPES = ["elevation", "marking_plan", "panel", "column", "connection_detail", "beam"] as const;
type ValidOptionType = typeof VALID_OPTION_TYPES[number];

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);
  if (isNaN(projectId)) return notFound("Project");

  if (!(await requireEditor(projectId, user.userId))) return forbidden();

  const sp = req.nextUrl.searchParams;
  const optionType = sp.get("optionType");
  const level = sp.get("level") ?? undefined;
  const zone  = sp.get("zone")  ?? undefined;

  if (!optionType) return err("optionType is required");
  if (!(VALID_OPTION_TYPES as ReadonlyArray<string>).includes(optionType)) return err("Invalid optionType");

  const submissions = await prisma.drawingSubmission.findMany({
    where: {
      projectId,
      optionType: optionType as ValidOptionType,
      ...(level !== undefined ? { level } : {}),
      ...(zone  !== undefined ? { zone  } : {}),
    },
    select: { id: true, filePath: true },
  });

  // Delete files from disk (best-effort)
  for (const sub of submissions) {
    try { await unlink(absoluteFromRelative(sub.filePath)); } catch { /* file may not exist */ }
  }

  const { count } = await prisma.drawingSubmission.deleteMany({
    where: {
      projectId,
      optionType: optionType as ValidOptionType,
      ...(level !== undefined ? { level } : {}),
      ...(zone  !== undefined ? { zone  } : {}),
    },
  });

  return ok({ deleted: count });
}
