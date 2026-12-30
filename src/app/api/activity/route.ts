import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getRecentActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

/** Only fetch the feed on demand. Staff see their own activity, supervisors and owners see all. */
export async function GET() {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Authentication required" }, { status: 401, headers });
  const events = await getRecentActivity(user);
  return NextResponse.json({ events }, { headers });
}
