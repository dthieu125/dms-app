import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, created, err, unauthorized } from "@/lib/apiResponse";
import { MemberRole } from "@/generated/prisma/client";
import { Prisma } from "@/generated/prisma/client";

// ─── GET /api/projects — list projects for current user ───────────
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const memberships = await prisma.projectMember.findMany({
    where: { userId: user.userId },
    include: {
      project: {
        include: {
          creator: { select: { id: true, name: true, email: true } },
          customer: { select: { id: true, name: true } },
          _count: { select: { members: true, submissions: true } },
        },
      },
    },
    orderBy: { assignedAt: "desc" },
  });

  const projects = memberships.map((m: typeof memberships[number]) => ({
    ...m.project,
    myRole: m.role,
  }));

  return ok(projects);
}

// ─── POST /api/projects — create project + admin + levels ─────────
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  try {
    const body = await req.json();
    const { name, description, customerId, levels } = body as {
      name?: string;
      description?: string;
      customerId?: number | null;
      levels?: {
        panel?: string[];
        column?: string[];
        marking_plan?: string[];
      };
    };

    if (!name || name.trim() === "") {
      return err("Project name is required");
    }

    // Build level records from input
    const levelRows: { name: string; levelType: "panel" | "column" | "marking_plan" }[] = [];
    if (levels) {
      for (const lv of levels.panel ?? []) {
        if (lv.trim()) levelRows.push({ name: lv.trim(), levelType: "panel" });
      }
      for (const lv of levels.column ?? []) {
        if (lv.trim()) levelRows.push({ name: lv.trim(), levelType: "column" });
      }
      for (const lv of levels.marking_plan ?? []) {
        if (lv.trim()) levelRows.push({ name: lv.trim(), levelType: "marking_plan" });
      }
    }

    // Transaction: create project + assign creator as admin + create levels
    const project = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const proj = await tx.project.create({
        data: {
          name: name.trim(),
          description: description?.trim() ?? null,
          createdBy: user.userId,
          customerId: customerId ?? null,
        },
      });

      await tx.projectMember.create({
        data: { projectId: proj.id, userId: user.userId, role: MemberRole.admin },
      });

      if (levelRows.length > 0) {
        await tx.projectLevel.createMany({
          data: levelRows.map((l) => ({ ...l, projectId: proj.id })),
          skipDuplicates: true,
        });
      }

      return proj;
    });

    return created({ ...project, myRole: MemberRole.admin });
  } catch (e) {
    console.error("[POST /api/projects]", e);
    return err("Internal server error", 500);
  }
}

