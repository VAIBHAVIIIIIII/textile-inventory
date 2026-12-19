import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./db";
import { SESSION_COOKIE, verifySession, type SessionUser } from "./session";

/** The signed-in user, checked against the database once per request so a switched-off login stops working at once. */
export const getSession = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const token = await verifySession(store.get(SESSION_COOKIE)?.value);
  if (!token) return null;
  const u = await prisma.user.findUnique({ where: { id: token.uid }, select: { id: true, name: true, role: true, active: true } });
  if (!u || !u.active) return null;
  return { uid: u.id, name: u.name, role: u.role };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSession();
  if (!user) redirect("/login");
  return user;
}

/** Owner and supervisor: daily view, labels, racks. */
export async function requireSupervisor(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role === "STAFF") redirect("/?denied=1");
  return user;
}

export async function requireOwner(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "OWNER") redirect("/?denied=1");
  return user;
}

export const isOwner = (u: SessionUser) => u.role === "OWNER";
export const isSupervisor = (u: SessionUser) => u.role !== "STAFF";
