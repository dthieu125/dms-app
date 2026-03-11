import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { ok, unauthorized } from "@/lib/apiResponse";

// ─── GET /api/notifications ────────────────────────────────────────
// Returns the current user's notifications (latest 50, unread first)
export async function GET(_req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const notifications = await prisma.notification.findMany({
    where: { userId: user.userId },
    orderBy: [{ isRead: "asc" }, { createdAt: "desc" }],
    take: 50,
    include: {
      project: { select: { id: true, name: true } },
    },
  });

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return ok({ notifications, unreadCount });
}

// ─── PATCH /api/notifications ─────────────────────────────────────
// Mark all (or specific) notifications as read
// body: { ids?: number[] }  — omit ids to mark all as read
export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();

  const body = await req.json().catch(() => ({})) as { ids?: number[] };

  if (body.ids && body.ids.length > 0) {
    await prisma.notification.updateMany({
      where: { userId: user.userId, id: { in: body.ids } },
      data: { isRead: true },
    });
  } else {
    await prisma.notification.updateMany({
      where: { userId: user.userId, isRead: false },
      data: { isRead: true },
    });
  }

  return ok({ ok: true });
}
