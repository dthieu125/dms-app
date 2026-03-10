import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, unauthorized, forbidden } from "@/lib/apiResponse";
import { requireMember } from "@/lib/projectAuth";

type Params = { params: Promise<{ id: string }> };

// ─── GET /api/projects/:id/stats ─────────────────────────────────
// Returns progress %, IFC/IFA breakdown, by-type chart data, slot completion info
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

  // Total expected = sum of panel drawings + column drawings across all levels
  const totalPanels  = levels.reduce((s, l) => s + l.panelCount,  0);
  const totalColumns = levels.reduce((s, l) => s + l.columnCount, 0);
  const totalExpected = totalPanels + totalColumns;

  const submissions = await prisma.drawingSubmission.findMany({
    where: { projectId },
    include: { submitter: { select: { id: true, name: true, email: true } } },
    orderBy: { submittedAt: "desc" },
  });

  // Latest submission per slot key (optionType:level:drawingName)
  const latestPerSlot = new Map<string, typeof submissions[number]>();
  for (const s of submissions) {
    const key = `${s.optionType}:${s.level ?? ""}:${s.drawingName ?? ""}`;
    if (!latestPerSlot.has(key)) latestPerSlot.set(key, s);
  }

  const slotValues     = [...latestPerSlot.values()];
  const submittedCount = slotValues.length;
  const ifcCount       = slotValues.filter((s) => s.status === "IFC").length;
  const ifaCount       = slotValues.filter((s) => s.status === "IFA").length;
  const progress       = totalExpected > 0 ? Math.round((submittedCount / totalExpected) * 100) : 0;

  // Per-type counts
  const panelKeys  = slotValues.filter((s) => s.optionType === "panel");
  const columnKeys = slotValues.filter((s) => s.optionType === "column");

  const byType = {
    panel:  {
      submitted: panelKeys.length,
      total:     totalPanels,
      ifc:       panelKeys.filter((s) => s.status === "IFC").length,
      ifa:       panelKeys.filter((s) => s.status === "IFA").length,
    },
    column: {
      submitted: columnKeys.length,
      total:     totalColumns,
      ifc:       columnKeys.filter((s) => s.status === "IFC").length,
      ifa:       columnKeys.filter((s) => s.status === "IFA").length,
    },
  };

  // Per-level stats for bar chart
  const levelStats = levels.map((l) => {
    const panelSubs  = slotValues.filter((s) => s.optionType === "panel"  && s.level === l.name);
    const columnSubs = slotValues.filter((s) => s.optionType === "column" && s.level === l.name);
    return {
      level:       l.name,
      order:       l.order,
      panelCount:  l.panelCount,
      columnCount: l.columnCount,
      ifaPanel:    panelSubs.filter((s) => s.status === "IFA").length,
      ifcPanel:    panelSubs.filter((s) => s.status === "IFC").length,
      ifaColumn:   columnSubs.filter((s) => s.status === "IFA").length,
      ifcColumn:   columnSubs.filter((s) => s.status === "IFC").length,
    };
  });

  // Slot info for the Project Info tab (panel/column per level)
  const slotInfo: { type: string; level: string | null; submitted: boolean; status: string | null }[] = [
    ...levels.flatMap((l) => [
      ...(l.panelCount > 0
        ? [{ type: "Panel", level: l.name, submitted: panelKeys.some((s) => s.level === l.name), status: panelKeys.find((s) => s.level === l.name)?.status ?? null }]
        : []),
      ...(l.columnCount > 0
        ? [{ type: "Column", level: l.name, submitted: columnKeys.some((s) => s.level === l.name), status: columnKeys.find((s) => s.level === l.name)?.status ?? null }]
        : []),
    ]),
  ];

  const lastSubmission = submissions[0] ?? null;
  const memberCount    = await prisma.projectMember.count({ where: { projectId } });

  return ok({
    totalExpected,
    submittedCount,
    ifcCount,
    ifaCount,
    progress,
    lastSubmission,
    memberCount,
    byType,
    slotInfo,
    levelStats,
  });
}

