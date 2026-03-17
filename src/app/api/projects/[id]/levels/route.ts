import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, created, err, unauthorized, notFound, forbidden } from "@/lib/apiResponse";
import { requireMember, requireAdmin } from "@/lib/projectAuth";

type Params = { params: Promise<{ id: string }> };

// ─── GET /api/projects/:id/levels ────────────────────────────────
export async function GET(_req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);

  if (!(await requireMember(projectId, user.userId))) return forbidden();

  const levels = await prisma.projectLevel.findMany({
    where: { projectId },
    orderBy: [{ order: "asc" }, { name: "asc" }],
  });

  const totalPanels  = levels.reduce((s, l) => s + l.panelCount,  0);
  const totalColumns = levels.reduce((s, l) => s + l.columnCount, 0);

  return ok({ levels, totalPanels, totalColumns, totalDrawings: totalPanels + totalColumns });
}

// ─── POST /api/projects/:id/levels ───────────────────────────────
export async function POST(req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);

  if (!(await requireAdmin(projectId, user.userId))) return forbidden();

  try {
    const body = await req.json();
    const { name, panelCount, columnCount, order, pourZone } = body as {
      name?: string;
      panelCount?: number;
      columnCount?: number;
      order?: number;
      pourZone?: string | null;
    };

    if (!name || name.trim() === "") return err("Level name is required");

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) return notFound("Project not found");

    const level = await prisma.projectLevel.create({
      data: {
        projectId,
        name: name.trim(),
        panelCount:  Math.max(0, Number(panelCount)  || 0),
        columnCount: Math.max(0, Number(columnCount) || 0),
        order:       Number(order) || 0,
        pourZone: pourZone?.trim() || null,
      },
    });

    return created(level);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "";
    if (msg.includes("Unique constraint")) return err("A level with this name already exists");
    console.error("[POST /api/projects/:id/levels]", e);
    return err("Internal server error", 500);
  }
}
