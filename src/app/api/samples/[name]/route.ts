import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

const FILES = new Set([
  "mill-packing-list.csv", "amazon-orders.txt", "amazon-returns.csv", "flipkart-orders.csv", "flipkart-returns.csv", "meesho-orders.csv", "meesho-returns.csv",
]);

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!FILES.has(name)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = await readFile(path.join(process.cwd(), "samples", name));
  return new NextResponse(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"` },
  });
}
