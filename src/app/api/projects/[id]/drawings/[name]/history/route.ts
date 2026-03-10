import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, unauthorized, forbidden, notFound } from "@/lib/apiResponse";
import { requireMember } from "@/lib/projectAuth";

interface Ctx {
  params: Promise<{ id: string; name: string }>;
}

// GET /api/projects/:id/drawings/:name/history
// Returns full revision history for a specific drawing
export async function GET(_req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id, name } = await params;
  const projectId = Number(id);
  if (isNaN(projectId)) return notFound("Project");

  if (!(await requireMember(projectId, user.userId))) return forbidden();

  const drawingName = decodeURIComponent(name);

  const history = await prisma.drawingSubmission.findMany({
    where: { projectId, drawingName },
    include: {
      submitter: { select: { id: true, name: true, email: true } },
    },
    orderBy: { submittedAt: "desc" },
  });

  if (history.length === 0) return notFound("Drawing");

  return ok({ drawingName, history });
}
