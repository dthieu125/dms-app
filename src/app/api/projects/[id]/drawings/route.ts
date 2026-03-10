import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, unauthorized, forbidden, notFound } from "@/lib/apiResponse";
import { requireMember } from "@/lib/projectAuth";

interface Ctx {
  params: Promise<{ id: string }>;
}

// GET /api/projects/:id/drawings
// Default: returns the latest revision per drawing (Dashboard view)
// ?all=true: returns all submissions ordered by submittedAt desc (Internal tab)
export async function GET(req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);
  if (isNaN(projectId)) return notFound("Project");

  if (!(await requireMember(projectId, user.userId))) return forbidden();

  const allFlag = req.nextUrl.searchParams.get("all") === "true";

  const allSubmissions = await prisma.drawingSubmission.findMany({
    where: { projectId },
    include: {
      submitter: { select: { id: true, name: true, email: true } },
    },
    orderBy: [{ submittedAt: "desc" }],
  });

  if (allFlag) {
    return ok(allSubmissions);
  }

  // Deduplicate: keep first occurrence (latest) per drawingName
  const seen = new Set<string>();
  const latestPerDrawing = allSubmissions.filter((s: typeof allSubmissions[number]) => {
    if (seen.has(s.drawingName)) return false;
    seen.add(s.drawingName);
    return true;
  });

  return ok(latestPerDrawing);
}
