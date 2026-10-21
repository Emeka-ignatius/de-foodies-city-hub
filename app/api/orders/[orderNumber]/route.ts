import { NextRequest, NextResponse } from "next/server";
import { auth } from "../../../../auth";
import { getTrackingSnapshot } from "../../../../lib/order-service";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ orderNumber: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { orderNumber } = await ctx.params;
  const snapshot = await getTrackingSnapshot(orderNumber, session.user);
  if (!snapshot) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(snapshot);
}
