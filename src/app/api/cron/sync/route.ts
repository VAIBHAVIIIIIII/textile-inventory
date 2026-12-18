import { NextResponse } from "next/server";
import { syncAllChannels } from "@/lib/channels/api";

export const runtime = "nodejs";

// Call every 15 minutes: curl -H "Authorization: Bearer $CRON_SECRET" https://your-host/api/cron/sync
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }
  return NextResponse.json({ results: await syncAllChannels() });
}
export const GET = handle;
export const POST = handle;
