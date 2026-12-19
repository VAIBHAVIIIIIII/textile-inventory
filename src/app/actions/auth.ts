"use server";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE, signSession } from "@/lib/session";
import { parseLang } from "@/lib/i18n";

const MAX_TRIES = 5;
const LOCK_MINUTES = 5;

export async function loginWithPin(userId: number, pin: string): Promise<{ ok: false; error: string } | { ok: true }> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.active) return { ok: false, error: "This login is switched off" };
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
    return { ok: false, error: `Too many wrong PINs. Try again in ${mins} min` };
  }
  const good = /^\d{4,6}$/.test(pin) && (await bcrypt.compare(pin, user.pinHash));
  if (!good) {
    const tries = user.failedTries + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: tries >= MAX_TRIES ? { failedTries: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60000) } : { failedTries: tries },
    });
    return { ok: false, error: tries >= MAX_TRIES ? `Wrong PIN. Locked for ${LOCK_MINUTES} min` : `Wrong PIN (${MAX_TRIES - tries} tries left)` };
  }
  await prisma.user.update({ where: { id: user.id }, data: { failedTries: 0, lockedUntil: null } });
  const token = await signSession({ uid: user.id, name: user.name, role: user.role });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 12,
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
  });
  return { ok: true };
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function setLang(lang: string) {
  (await cookies()).set("lang", parseLang(lang), { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}
