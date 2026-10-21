import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { runSubscriptionBilling } from "../../../../lib/subscription-billing";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: NextRequest, secret: string) {
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Daily billing run. Vercel Cron sends `Authorization: Bearer $CRON_SECRET` automatically. */
async function handle(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not configured" }, { status: 503 });
  if (!authorized(req, secret)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const summary = await runSubscriptionBilling();
  return NextResponse.json(summary);
}

export { handle as GET, handle as POST };
