import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { unauthorized, notFound } from "@/lib/apiResponse";

const storageRoot = () => process.env.STORAGE_ROOT ?? "./storage";

type Ctx = { params: Promise<{ docId: string }> };

const EXT_TO_MIME: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  txt: "text/plain",
  csv: "text/csv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  zip: "application/zip",
  dwg: "application/octet-stream",
};

function mimeFromFilename(filename: string): string {
  const ext = path.extname(filename).replace(".", "").toLowerCase();
  return EXT_TO_MIME[ext] ?? "application/octet-stream";
}

// GET /api/documents/[docId]/file — serve the file inline
export async function GET(_req: NextRequest, { params }: Ctx) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { docId } = await params;
  const id = parseInt(docId, 10);
  if (isNaN(id)) return notFound();

  const doc = await prisma.generalDocument.findUnique({ where: { id } });
  if (!doc) return notFound();

  const abs = path.resolve(process.cwd(), storageRoot(), doc.filePath);
  if (!fs.existsSync(abs)) return notFound();

  const buffer = fs.readFileSync(abs);
  const mime = mimeFromFilename(doc.originalFilename);
  const safeFilename = encodeURIComponent(doc.originalFilename);

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `inline; filename*=UTF-8''${safeFilename}`,
      "Content-Length": String(buffer.length),
    },
  });
}
