"use server";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE, signSession } from "@/lib/session";
import { requireOwner } from "@/lib/auth";
import { str, fail, done } from "@/lib/form";

export async function login(form: FormData) {
  const email = str(form, "email").toLowerCase();
  const password = str(form, "password");
  const next = str(form, "next");
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.active || !(await bcrypt.compare(password, user.passwordHash))) {
    redirect(`/login?error=${encodeURIComponent("Wrong email or password")}${next ? `&next=${encodeURIComponent(next)}` : ""}`);
  }
  const token = await signSession({ uid: user.id, name: user.name, role: user.role });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
    path: "/", maxAge: 7 * 24 * 3600,
  });
  redirect(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function createUser(form: FormData) {
  await requireOwner();
  try {
    const password = str(form, "password");
    if (password.length < 6) throw new Error("Use a password of at least 6 characters");
    await prisma.user.create({
      data: {
        name: str(form, "name"), email: str(form, "email").toLowerCase(), role: str(form, "role") === "OWNER" ? "OWNER" : "STAFF",
        passwordHash: await bcrypt.hash(password, 10),
      },
    });
  } catch (e) { fail("/users", e); }
  done("/users", "User added");
}

export async function toggleUser(form: FormData) {
  const me = await requireOwner();
  const id = Number(str(form, "id"));
  if (id === me.uid) fail("/users", new Error("You can't switch off your own login"));
  const u = await prisma.user.findUniqueOrThrow({ where: { id } });
  await prisma.user.update({ where: { id }, data: { active: !u.active } });
  done("/users", u.active ? "Login switched off" : "Login switched on");
}

export async function resetPassword(form: FormData) {
  await requireOwner();
  const id = Number(str(form, "id"));
  const password = str(form, "password");
  if (password.length < 6) fail("/users", new Error("Use a password of at least 6 characters"));
  await prisma.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(password, 10) } });
  done("/users", "Password changed");
}
