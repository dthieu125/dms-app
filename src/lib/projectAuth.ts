import { prisma } from "@/lib/prisma";
import { MemberRole } from "@/generated/prisma/client";

// ─── Check if user is a member of the project ──────────────────────
export async function getProjectRole(
  projectId: number,
  userId: number
): Promise<MemberRole | null> {
  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
    select: { role: true },
  });
  return member?.role ?? null;
}

// ─── Require at least viewer role ─────────────────────────────────
export async function requireMember(
  projectId: number,
  userId: number
): Promise<boolean> {
  const role = await getProjectRole(projectId, userId);
  return role !== null;
}

// ─── Require editor or admin role ─────────────────────────────────
export async function requireEditor(
  projectId: number,
  userId: number
): Promise<boolean> {
  const role = await getProjectRole(projectId, userId);
  return role === MemberRole.editor || role === MemberRole.admin;
}

// ─── Require admin role ────────────────────────────────────────────
export async function requireAdmin(
  projectId: number,
  userId: number
): Promise<boolean> {
  const role = await getProjectRole(projectId, userId);
  return role === MemberRole.admin;
}

