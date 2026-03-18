import { NextRequest } from "next/server";
import { SignJWT } from "jose";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ok, unauthorized, forbidden, err, notFound } from "@/lib/apiResponse";
import { requireMember } from "@/lib/projectAuth";

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET ?? "dms-fallback-secret"
);

type Params = { params: Promise<{ id: string }> };

// POST /api/projects/:id/share
// Body: { submissionId: number }
// Returns: { url: string } with a signed share token valid for 7 days
export async function POST(req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);
  if (isNaN(projectId)) return notFound("Project");

  if (!(await requireMember(projectId, user.userId))) return forbidden();

  let body: { submissionId?: number };
  try {
    body = await req.json();
  } catch {
    return err("Invalid JSON");
  }

  const { submissionId } = body;
  if (!submissionId || isNaN(submissionId)) return err("submissionId is required");

  const submission = await prisma.drawingSubmission.findFirst({
    where: { id: submissionId, projectId },
    select: { id: true, filePath: true, originalFilename: true, drawingName: true },
  });
  if (!submission) return notFound("Submission");

  const token = await new SignJWT({
    type: "share",
    submissionId: submission.id,
    projectId,
    filePath: submission.filePath,
    originalFilename: submission.originalFilename ?? submission.drawingName,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(JWT_SECRET);

  const origin = req.nextUrl.origin;
  return ok({ url: `${origin}/api/share/${token}` });
}
