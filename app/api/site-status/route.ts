import { NextResponse } from "next/server";
import { getSiteStatus } from "@/lib/branch-pause-service";

export const dynamic = "force-dynamic";

/** Whether the kitchen is open, cooking later, or not taking orders. Public: it is what the menu itself shows. */
export async function GET() {
  try {
    return NextResponse.json(await getSiteStatus(), { headers: { "Cache-Control": "no-store" } });
  } catch {
    // Can't tell: treat as open, so a database hiccup never locks customers out (the order itself is checked again).
    return NextResponse.json({ kind: "open" }, { headers: { "Cache-Control": "no-store" } });
  }
}
