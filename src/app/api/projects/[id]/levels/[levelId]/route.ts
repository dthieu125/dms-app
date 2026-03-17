import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, err, unauthorized, notFound, forbidden } from "@/lib/apiResponse";
import { requireAdmin } from "@/lib/projectAuth";

type Params = { params: Promise<{ id: string; levelId: string }> };

// ─── PUT /api/projects/:id/levels/:levelId ────────────────────────
export async function PUT(req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id, levelId } = await params;
  const projectId = Number(id);

  if (!(await requireAdmin(projectId, user.userId))) return forbidden();

  const level = await prisma.projectLevel.findUnique({ where: { id: Number(levelId) } });
  if (!level || level.projectId !== projectId) return notFound("Level not found");

  const body = await req.json();
  const { name, panelCount, columnCount, order, pourZone } = body as {
    name?: string;
    panelCount?: number;
    columnCount?: number;
    order?: number;
    pourZone?: string | null;
  };

  try {
    const updated = await prisma.projectLevel.update({
      where: { id: Number(levelId) },
      data: {
        ...(name !== undefined        ? { name: name.trim() }                         : {}),
        ...(panelCount  !== undefined ? { panelCount:  Math.max(0, Number(panelCount))  } : {}),
        ...(columnCount !== undefined ? { columnCount: Math.max(0, Number(columnCount)) } : {}),
        ...(order !== undefined       ? { order: Number(order) }                        : {}),
        ...("pourZone" in body        ? { pourZone: (pourZone?.trim()) || null }        : {}),
      },
    });
    return ok(updated);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "";
    if (msg.includes("Unique constraint")) return err("A level with this name already exists");
    console.error("[PUT /api/projects/:id/levels/:levelId]", e);
    return err("Internal server error", 500);
  }
}

// ─── DELETE /api/projects/:id/levels/:levelId ─────────────────────
export async function DELETE(_req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id, levelId } = await params;
  const projectId = Number(id);

  if (!(await requireAdmin(projectId, user.userId))) return forbidden();

  const level = await prisma.projectLevel.findUnique({ where: { id: Number(levelId) } });
  if (!level || level.projectId !== projectId) return notFound("Level not found");

  try {
    await prisma.projectLevel.delete({ where: { id: Number(levelId) } });
    return ok({ deleted: true });
  } catch (e) {
    console.error("[DELETE /api/projects/:id/levels/:levelId]", e);
    return err("Internal server error", 500);
  }
}
