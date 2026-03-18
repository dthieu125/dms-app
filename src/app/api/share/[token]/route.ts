import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import fs from "fs";
import { absoluteFromRelative } from "@/lib/fileStorage";

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET ?? "dms-fallback-secret"
);

type Params = { params: Promise<{ token: string }> };

// GET /api/share/[token]
// Public endpoint — no authentication required.
// Validates the share JWT and serves the file directly.
export async function GET(_req: NextRequest, { params }: Params) {
  const { token } = await params;

  let payload: { type?: string; filePath?: string; originalFilename?: string };
  try {
    const { payload: p } = await jwtVerify(token, JWT_SECRET);
    payload = p as typeof payload;
  } catch {
    return new NextResponse("Invalid or expired share link", { status: 401 });
  }

  if (payload.type !== "share" || !payload.filePath) {
    return new NextResponse("Invalid share token", { status: 400 });
  }

  const absolutePath = absoluteFromRelative(payload.filePath);
  if (!fs.existsSync(absolutePath)) {
    return new NextResponse("File not found", { status: 404 });
  }

  const fileBuffer = fs.readFileSync(absolutePath);
  const filename = payload.originalFilename ?? payload.filePath.split("/").pop() ?? "file";
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";

  const MIME_MAP: Record<string, string> = {
    pdf: "application/pdf",
    dwg: "application/octet-stream",
    dxf: "application/octet-stream",
  };
  const contentType = MIME_MAP[ext] ?? "application/octet-stream";

  return new NextResponse(fileBuffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(filename)}"`,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
