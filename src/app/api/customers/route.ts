import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, created, err, unauthorized } from "@/lib/apiResponse";

// ─── GET /api/customers — list all customers ──────────────────────
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const customers = await prisma.customer.findMany({
    include: {
      creator: { select: { id: true, name: true } },
      _count: { select: { projects: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return ok(customers);
}

// ─── POST /api/customers — create customer ────────────────────────
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  try {
    const body = await req.json();
    const { name, contactEmail, description } = body as {
      name?: string;
      contactEmail?: string;
      description?: string;
    };

    if (!name || name.trim() === "") {
      return err("Customer name is required");
    }

    const customer = await prisma.customer.create({
      data: {
        name: name.trim(),
        contactEmail: contactEmail?.trim() || null,
        description: description?.trim() || null,
        createdBy: user.userId,
      },
      include: {
        creator: { select: { id: true, name: true } },
        _count: { select: { projects: true } },
      },
    });

    return created(customer);
  } catch (e) {
    console.error("[POST /api/customers]", e);
    return err("Internal server error", 500);
  }
}
