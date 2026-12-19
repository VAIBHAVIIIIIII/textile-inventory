import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { labelData } from "@/lib/labelData";
import { zpl } from "@/lib/labels";

/** Labels as ZPL, for sending straight to a Zebra-language printer. */
export async function GET(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const labels = await labelData(req.nextUrl.searchParams.get("codes") ?? "");
  return new NextResponse(labels.map(zpl).join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": `attachment; filename="labels.zpl"` },
  });
}
