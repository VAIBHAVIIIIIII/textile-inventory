import { prisma } from "./db";
import type { SessionUser } from "./session";

/** Staff see only their own actions. The caller must supply a verified session. */
export function getRecentActivity(user: SessionUser) {
  return prisma.event.findMany({
    where: user.role === "STAFF" ? { userId: user.uid } : {},
    orderBy: [{ at: "desc" }, { id: "desc" }],
    take: 20,
    select: {
      id: true, type: true, at: true, note: true, warning: true,
      user: { select: { name: true } }, item: { select: { code: true } },
    },
  });
}
