import { NextRequest } from "next/server";
import path from "path";
import fs from "fs";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, created, err, unauthorized } from "@/lib/apiResponse";

const storageRoot = () => process.env.STORAGE_ROOT ?? "./storage";

function getSharedDocsDir(): string {
  return path.resolve(process.cwd(), storageRoot(), "shared", "documents");
}

// GET /api/documents — list all general documents
export async function GET(_req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const docs = await prisma.generalDocument.findMany({
    orderBy: { uploadedAt: "desc" },
    include: { uploader: { select: { id: true, name: true } } },
  });

  return ok(docs);
}

// POST /api/documents — upload one or more files
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const formData = await req.formData();
  const files = formData.getAll("file") as File[];

  if (files.length === 0) return err("No files provided");

  const dir = getSharedDocsDir();
  fs.mkdirSync(dir, { recursive: true });

  const created_docs = [];

  for (const file of files) {
    const originalFilename = file.name;
    const ext = path.extname(originalFilename);
    const safeName = originalFilename.replace(/[/\\<>:"|?*]/g, "_");
    const unique = `${Date.now()}_${Math.random().toString(36).slice(2)}_${safeName}`;
    const absolutePath = path.join(dir, unique);
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(absolutePath, buffer);

    const relativePath = path.relative(path.resolve(process.cwd(), storageRoot()), absolutePath);

    const doc = await prisma.generalDocument.create({
      data: {
        name: originalFilename.replace(/\.[^.]+$/, ""),
        filePath: relativePath,
        originalFilename,
        uploadedBy: user.userId,
      },
      include: { uploader: { select: { id: true, name: true } } },
    });

    created_docs.push(doc);
    void ext; // suppress unused warning
  }

  return created(created_docs);
}
