import { NextRequest } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, created, err, unauthorized, forbidden } from "@/lib/apiResponse";
import { requireMember, requireAdmin } from "@/lib/projectAuth";

type Params = { params: Promise<{ id: string }> };

// ─── GET /api/projects/:id/requirements ──────────────────────────
export async function GET(_req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);

  if (!(await requireMember(projectId, user.userId))) return forbidden();

  const reqs = await prisma.projectRequirement.findMany({
    where: { projectId },
    include: { uploader: { select: { id: true, name: true } } },
    orderBy: { uploadedAt: "desc" },
  });

  return ok(reqs);
}

// ─── POST /api/projects/:id/requirements ─────────────────────────
export async function POST(req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);

  if (!(await requireAdmin(projectId, user.userId))) return forbidden();

  const formData = await req.formData();
  const files = formData.getAll("file") as File[];
  if (files.length === 0) return err("At least one file is required");

  const storageRoot = process.env.STORAGE_ROOT ?? "./storage";
  const dir = path.resolve(process.cwd(), storageRoot, "projects", String(projectId), "Requirements");
  await mkdir(dir, { recursive: true });

  const results = [];
  for (const file of files) {
    const ext = path.extname(file.name).toLowerCase() || ".bin";
    const safeName = path.basename(file.name, ext).replace(/[/\\<>:"|?*]/g, "_");
    const timestamp = Date.now();
    const filename = `${safeName}_${timestamp}${ext}`;
    const absolutePath = path.join(dir, filename);
    const relativePath = path.join("projects", String(projectId), "Requirements", filename);

    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(absolutePath, buffer);

    const record = await prisma.projectRequirement.create({
      data: {
        projectId,
        name: path.basename(file.name, ext),
        filePath: relativePath,
        originalFilename: file.name,
        uploadedBy: user.userId,
      },
      include: { uploader: { select: { id: true, name: true } } },
    });
    results.push(record);
  }

  return created(results);
}
