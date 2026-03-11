import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, err, unauthorized, forbidden, notFound } from "@/lib/apiResponse";
import { requireAdmin } from "@/lib/projectAuth";
import { MemberRole } from "@/generated/prisma/client";

interface Ctx {
  params: Promise<{ id: string; uid: string }>;
}

// ─── PUT /api/projects/:id/members/:uid — update role ────────────
export async function PUT(req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id, uid } = await params;
  const projectId = Number(id);
  const targetUserId = Number(uid);
  if (isNaN(projectId) || isNaN(targetUserId)) return notFound("Member");

  if (!(await requireAdmin(projectId, user.userId))) return forbidden();

  const body = await req.json();
  const { role } = body as { role?: string };

  if (!["admin", "editor", "viewer"].includes(role ?? "")) {
    return err("role must be admin, editor or viewer");
  }

  // Prevent removing the last admin
  if (role !== "admin") {
    const adminCount = await prisma.projectMember.count({
      where: { projectId, role: MemberRole.admin },
    });
    const currentMember = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: targetUserId } },
    });
    if (currentMember?.role === MemberRole.admin && adminCount <= 1) {
      return err("Cannot remove the last admin of the project", 409);
    }
  }

  const updated = await prisma.projectMember.update({
    where: { projectId_userId: { projectId, userId: targetUserId } },
    data: { role: role as MemberRole },
    include: { user: { select: { id: true, name: true, email: true } } },
  });

  return ok(updated);
}

// ─── DELETE /api/projects/:id/members/:uid ────────────────────────
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id, uid } = await params;
  const projectId = Number(id);
  const targetUserId = Number(uid);
  if (isNaN(projectId) || isNaN(targetUserId)) return notFound("Member");

  if (!(await requireAdmin(projectId, user.userId))) return forbidden();

  // Prevent removing the last admin
  const currentMember = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: targetUserId } },
  });
  if (currentMember?.role === MemberRole.admin) {
    const adminCount = await prisma.projectMember.count({
      where: { projectId, role: MemberRole.admin },
    });
    if (adminCount <= 1) {
      return err("Cannot remove the last admin of the project", 409);
    }
  }

  await prisma.projectMember.delete({
    where: { projectId_userId: { projectId, userId: targetUserId } },
  });

  // Notify removed member
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { name: true } });
  await prisma.notification.create({
    data: {
      userId: targetUserId,
      projectId,
      type: "member_removed",
      message: `You were removed from project "${project?.name ?? projectId}".`,
    },
  });

  return ok({ message: "Member removed" });
}
