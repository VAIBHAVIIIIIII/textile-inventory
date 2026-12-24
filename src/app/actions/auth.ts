"use server";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE, signSession } from "@/lib/session";
import { translate } from "@/lib/i18n";
import { getLang } from "@/lib/lang";

const MAX_TRIES = 5;
const LOCK_MINUTES = 5;

export async function loginWithPin(userId: number, pin: string): Promise<{ ok: false; error: string } | { ok: true }> {
  const lang = await getLang();
  const t = (k: string, p?: Record<string, number>) => translate(lang, k, p);
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.active) return { ok: false, error: t("This login is switched off") };
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
    return { ok: false, error: t("Too many wrong PINs. Try again in {n} min", { n: mins }) };
  }
  // An old database or an old Prisma client can give a user with no PIN: say so instead of crashing.
  if (!user.pinHash) return { ok: false, error: t("This login has no PIN yet. Run the setup in the README first.") };
  const good = /^\d{4,6}$/.test(pin) && (await bcrypt.compare(pin, user.pinHash));
  if (!good) {
    const tries = user.failedTries + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: tries >= MAX_TRIES ? { failedTries: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60000) } : { failedTries: tries },
    });
    return { ok: false, error: tries >= MAX_TRIES ? t("Wrong PIN. Locked for {n} min", { n: LOCK_MINUTES }) : t("Wrong PIN ({n} tries left)", { n: MAX_TRIES - tries }) };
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

