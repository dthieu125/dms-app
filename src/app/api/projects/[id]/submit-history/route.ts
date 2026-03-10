import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, created, err, unauthorized, forbidden } from "@/lib/apiResponse";
import { requireMember, requireAdmin } from "@/lib/projectAuth";

type Params = { params: Promise<{ id: string }> };

// ─── GET /api/projects/:id/submit-history ────────────────────────
// Returns all submit packages (history) for the project
export async function GET(_req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);

  if (!(await requireMember(projectId, user.userId))) return forbidden();

  const packages = await prisma.submitPackage.findMany({
    where: { projectId },
    include: {
      submittedBy: { select: { id: true, name: true } },
      requestedBy: { select: { id: true, name: true } },
    },
    orderBy: { submittedAt: "desc" },
    take: 100,
  });

  return ok(packages);
}

// ─── POST /api/projects/:id/submit-history ───────────────────────
// Records a direct admin submit (without temp queue) into history
// Body: { packageName, filesJson, submissionIds }
export async function POST(req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);

  if (!(await requireAdmin(projectId, user.userId))) return forbidden();

  const body = await req.json().catch(() => ({})) as {
    packageName?: string;
    filesJson?: unknown[];
    submissionIds?: number[];
  };

  if (!body.packageName?.trim()) return err("packageName is required");

  const pkg = await prisma.submitPackage.create({
    data: {
      projectId,
      packageName: body.packageName.trim(),
      status: "submitted",
      submittedById: user.userId,
      requestedById: null,
      filesJson: (body.filesJson ?? []) as object[],
      submissionIds: body.submissionIds ?? [],
      zipRelPath: null,
    },
    include: {
      submittedBy: { select: { id: true, name: true } },
      requestedBy: { select: { id: true, name: true } },
    },
  });

  return created(pkg);
}
