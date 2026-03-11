import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, created, err, unauthorized, forbidden, notFound } from "@/lib/apiResponse";
import { requireMember, requireAdmin } from "@/lib/projectAuth";
import { MemberRole } from "@/generated/prisma/client";

interface Ctx {
  params: Promise<{ id: string }>;
}

// ─── GET /api/projects/:id/members ────────────────────────────────
export async function GET(_req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);
  if (isNaN(projectId)) return notFound("Project");

  if (!(await requireMember(projectId, user.userId))) return forbidden();

  const members = await prisma.projectMember.findMany({
    where: { projectId },
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { assignedAt: "asc" },
  });

  return ok(members);
}

// ─── POST /api/projects/:id/members — add member ─────────────────
export async function POST(req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);
  if (isNaN(projectId)) return notFound("Project");

  if (!(await requireAdmin(projectId, user.userId))) return forbidden();

  const body = await req.json();
  const { userId, role } = body as { userId?: number; role?: string };

  if (!userId) return err("userId is required");
  if (!["admin", "editor", "viewer"].includes(role ?? "")) {
    return err("role must be admin, editor or viewer");
  }

  const targetUser = await prisma.user.findUnique({ where: { id: userId } });
  if (!targetUser) return notFound("User");

  const existing = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
  });
  if (existing) return err("User is already a member of this project", 409);

  const member = await prisma.projectMember.create({
    data: { projectId, userId, role: role as MemberRole },
    include: { user: { select: { id: true, name: true, email: true } } },
  });

  // Notify added member
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { name: true } });
  await prisma.notification.create({
    data: {
      userId,
      projectId,
      type: "member_added",
      message: `You were added to project "${project?.name ?? projectId}" as ${role}.`,
    },
  });

  return created(member);
}
