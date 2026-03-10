import { NextRequest } from "next/server";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, created, err, unauthorized, forbidden } from "@/lib/apiResponse";
import { requireMember, requireEditor } from "@/lib/projectAuth";
import { resolveExternalStorageDir, resolveExternalFilePaths } from "@/lib/fileStorage";

type Params = { params: Promise<{ id: string }> };

const VALID_CATEGORIES = ["architecture", "structure", "precast"] as const;

const VALID_SUBTYPES: Record<string, string[]> = {
  architecture: ["footing", "section", "concrete_setout", "precast_elevation", "wall_setout"],
  structure: ["marking_plan", "precast_elevation", "connection_detail", "footing"],
  precast: ["requirement", "markup"],
};

// ─── GET /api/projects/:id/external ──────────────────────────────
export async function GET(req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);

  if (!(await requireMember(projectId, user.userId))) return forbidden();

  const url = req.nextUrl;
  const category = url.searchParams.get("category") ?? undefined;
  const subType = url.searchParams.get("subType") ?? undefined;

  const docs = await prisma.externalDocument.findMany({
    where: {
      projectId,
      ...(category && { category }),
      ...(subType && { subType }),
    },
    include: {
      uploader: { select: { id: true, name: true, email: true } },
    },
    orderBy: { uploadedAt: "desc" },
  });

  return ok(docs);
}

// ─── POST /api/projects/:id/external ─────────────────────────────
// Accepts one or more files via `file` FormData key (multiple allowed).
// `name` is optional — defaults to original filename without extension.
export async function POST(req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const projectId = Number(id);

  if (!(await requireEditor(projectId, user.userId))) return forbidden();

  try {
    const formData = await req.formData();
    const category = (formData.get("category") as string | null) ?? "";
    const subType = (formData.get("subType") as string | null) ?? "";
    const files = formData.getAll("file") as File[];

    if (!VALID_CATEGORIES.includes(category as "architecture" | "structure" | "precast")) {
      return err("category must be 'architecture' or 'structure'");
    }
    if (!VALID_SUBTYPES[category]?.includes(subType)) {
      return err(`Invalid subType for category '${category}'`);
    }
    if (files.length === 0) return err("At least one file is required");

    const dir = resolveExternalStorageDir(projectId, category, subType);
    await mkdir(dir, { recursive: true });

    const created_docs = [];
    for (const file of files) {
      const ext = path.extname(file.name).toLowerCase() || ".pdf";
      // Derive display name from original filename (strip extension)
      const nameFromFile = path.basename(file.name, ext);
      const { absolutePath, relativePath } = resolveExternalFilePaths(
        projectId,
        category,
        subType,
        nameFromFile,
        null,
        ext
      );

      const buffer = Buffer.from(await file.arrayBuffer());
      await writeFile(absolutePath, buffer);

      const doc = await prisma.externalDocument.create({
        data: {
          projectId,
          category,
          subType,
          name: nameFromFile,
          revision: null,
          filePath: relativePath,
          originalFilename: file.name,
          uploadedBy: user.userId,
        },
        include: {
          uploader: { select: { id: true, name: true, email: true } },
        },
      });
      created_docs.push(doc);
    }

    return created(created_docs);
  } catch (e) {
    console.error("[POST /api/projects/:id/external]", e);
    return err("Internal server error", 500);
  }
}
