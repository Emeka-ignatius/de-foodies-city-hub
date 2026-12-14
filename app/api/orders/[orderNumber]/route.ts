import { NextRequest, NextResponse } from "next/server";
import { auth } from "../../../../auth";
import { getTrackingSnapshot } from "../../../../lib/order-service";

export const dynamic = "force-dynamic";

/** Signed-in owner or staff, or a guest holding the order's signed link (?t=…). Anyone else gets the same "not found". */
export async function GET(req: NextRequest, ctx: { params: Promise<{ orderNumber: string }> }) {
  const session = await auth();
  const guestToken = req.nextUrl.searchParams.get("t");
  if (!session?.user && !guestToken) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { orderNumber } = await ctx.params;
  const snapshot = await getTrackingSnapshot(orderNumber, session?.user ?? null, guestToken);
  if (!snapshot) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(snapshot);
}
