// MiaMe catalogue: product definitions only; no claim of live stock.
import { NextResponse } from "next/server";
import { getCatalog } from "@/lib/brain";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET() {
  return NextResponse.json(getCatalog(), { headers: { "Cache-Control": "no-store" } });
}
