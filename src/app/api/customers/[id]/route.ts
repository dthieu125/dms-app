import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, err, unauthorized, notFound } from "@/lib/apiResponse";

type Params = { params: Promise<{ id: string }> };

// ─── GET /api/customers/:id ───────────────────────────────────────
export async function GET(_req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const customerId = Number(id);

  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: {
      creator: { select: { id: true, name: true, email: true } },
      projects: {
        include: { _count: { select: { members: true, submissions: true } } },
        orderBy: { createdAt: "desc" },
      },
      _count: { select: { projects: true } },
    },
  });

  if (!customer) return notFound("Customer not found");
  return ok(customer);
}

// ─── PUT /api/customers/:id ───────────────────────────────────────
export async function PUT(req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const customerId = Number(id);

  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) return notFound("Customer not found");
  if (customer.createdBy !== user.userId) return err("Only the creator can edit this customer", 403);

  try {
    const body = await req.json();
    const { name, contactEmail, description } = body as {
      name?: string;
      contactEmail?: string;
      description?: string;
    };

    if (name !== undefined && name.trim() === "") {
      return err("Customer name cannot be empty");
    }

    const updated = await prisma.customer.update({
      where: { id: customerId },
      data: {
        ...(name !== undefined && { name: name.trim() }),
        ...(contactEmail !== undefined && { contactEmail: contactEmail.trim() || null }),
        ...(description !== undefined && { description: description.trim() || null }),
      },
      include: {
        creator: { select: { id: true, name: true } },
        _count: { select: { projects: true } },
      },
    });

    return ok(updated);
  } catch (e) {
    console.error("[PUT /api/customers/:id]", e);
    return err("Internal server error", 500);
  }
}

// ─── DELETE /api/customers/:id ────────────────────────────────────
export async function DELETE(_req: NextRequest, { params }: Params) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const customerId = Number(id);

  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) return notFound("Customer not found");
  if (customer.createdBy !== user.userId) return err("Only the creator can delete this customer", 403);

  await prisma.customer.delete({ where: { id: customerId } });
  return ok({ deleted: true });
}
