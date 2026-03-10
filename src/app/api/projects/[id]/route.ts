import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, err, unauthorized, forbidden, notFound } from "@/lib/apiResponse";
import { requireMember, requireAdmin } from "@/lib/projectAuth";

interface Ctx {
  params: Promise<{ id: string }>;
}

// ─── GET /api/projects/:id ─────────────────────────────────────────
export async function GET(_req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);
  if (isNaN(projectId)) return notFound("Project");

  if (!(await requireMember(projectId, user.userId))) return forbidden();

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      creator: { select: { id: true, name: true, email: true } },
      customer: { select: { id: true, name: true, contactEmail: true } },
      members: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
      levels: { orderBy: [{ order: "asc" }, { name: "asc" }] },
      _count: { select: { submissions: true } },
    },
  });

  if (!project) return notFound("Project");
  return ok(project);
}

// ─── PUT /api/projects/:id ─────────────────────────────────────────
export async function PUT(req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);
  if (isNaN(projectId)) return notFound("Project");

  if (!(await requireAdmin(projectId, user.userId))) return forbidden();

  const body = await req.json();
  const { name, description, projectNumber } = body as { name?: string; description?: string; projectNumber?: string };

  if (!name || name.trim() === "") return err("Project name is required");

  const project = await prisma.project.update({
    where: { id: projectId },
    data: {
      name: name.trim(),
      description: description?.trim() ?? null,
      projectNumber: projectNumber?.trim() ?? null,
    },
  });

  return ok(project);
}

// ─── DELETE /api/projects/:id ──────────────────────────────────────
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);
  if (isNaN(projectId)) return notFound("Project");

  if (!(await requireAdmin(projectId, user.userId))) return forbidden();

  await prisma.project.delete({ where: { id: projectId } });
  return ok({ message: "Project deleted" });
}
