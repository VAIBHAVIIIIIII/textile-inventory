import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseReport } from "@/lib/channels/parse";
import { fieldsFor, missingRequired, suggestMapping, type ImportKindKey } from "@/lib/channels/columns";
import { importOrdersFromRows, importReturnsFromRows } from "@/lib/channels/importer";

export const runtime = "nodejs";

const MAX_BYTES = 10 * 1024 * 1024;

export async function POST(req: Request) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const form = await req.formData();
  const file = form.get("file");
  const channelId = Number(form.get("channelId"));
  const kind = (form.get("kind") === "RETURNS" ? "RETURNS" : "ORDERS") as ImportKindKey;
  const mode = form.get("mode") === "commit" ? "commit" : "preview";
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a report file" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "That file is over 10 MB. Download a shorter date range." }, { status: 400 });
  const channel = await prisma.channel.findUnique({ where: { id: channelId } });
  if (!channel) return NextResponse.json({ error: "Pick a marketplace" }, { status: 400 });

  let parsed;
  try {
    parsed = await parseReport(file.name, Buffer.from(await file.arrayBuffer()));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }

  if (mode === "preview") {
    return NextResponse.json({
      headers: parsed.headers,
      sample: parsed.rows.slice(0, 5),
      rowCount: parsed.rows.length,
      mapping: suggestMapping(parsed.headers, kind),
      fields: fieldsFor(kind).map(({ key, label, required }) => ({ key, label, required: !!required })),
    });
  }

  let mapping: Record<string, string> = {};
  try { mapping = JSON.parse(String(form.get("mapping") ?? "{}")); } catch { /* fall through */ }
  mapping = Object.fromEntries(Object.entries(mapping).filter(([, h]) => h && parsed.headers.includes(h)));
  const missing = missingRequired(mapping, kind);
  if (missing.length) return NextResponse.json({ error: `Pick a column for: ${missing.join(", ")}` }, { status: 400 });

  const args = { channelId, fileName: file.name, rows: parsed.rows, mapping, userId: user.uid };
  const result = kind === "ORDERS" ? await importOrdersFromRows(args) : await importReturnsFromRows(args);
  return NextResponse.json({ result: { ...result, errors: result.errors.slice(0, 50) } });
}
