// Edge-safe session helpers (used by middleware and server code).
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "rt_session";

export type Role = "OWNER" | "SUPERVISOR" | "STAFF";
export type SessionUser = { uid: number; name: string; role: Role };

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is not set");
  return new TextEncoder().encode(s);
}

export async function signSession(user: SessionUser) {
  return new SignJWT({ ...user }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("12h").sign(secret());
}

export async function verifySession(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (typeof payload.uid !== "number") return null;
    const role = payload.role === "OWNER" || payload.role === "SUPERVISOR" ? payload.role : "STAFF";
    return { uid: payload.uid, name: String(payload.name), role };
  } catch {
    return null;
  }
}
