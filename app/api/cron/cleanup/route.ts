import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { FulfillmentStatus, PaymentStatus } from "@prisma/client";
import { db } from "../../../../lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const HOUR = 60 * 60 * 1000;
/** An order nobody paid for in this long is closed. (A payment that still arrives later is refunded automatically.) */
const UNPAID_AFTER_HOURS = 48;
const BATCH = 500;

function authorized(req: NextRequest, secret: string) {
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Daily housekeeping. Closes orders that were never paid and removes spent password-reset links.
 * Nothing is deleted from orders and paid orders are never touched. Vercel Cron sends `Authorization: Bearer $CRON_SECRET`.
 */
async function handle(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  // Same answer either way, so a scanner can't tell a missing secret from a wrong one. The real reason goes to the logs.
  if (!secret) {
    console.error("[cron/cleanup] CRON_SECRET is not configured");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!authorized(req, secret)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const now = Date.now();
  const staleBefore = new Date(now - UNPAID_AFTER_HOURS * HOUR);
  const dayAgo = new Date(now - 24 * HOUR);

  // Only orders still waiting for a payment that never came. The status check inside updateMany means an order paid a
  // moment ago is left alone even if it was in the list below.
  const stale = await db.instantOrder.findMany({
    where: { paymentStatus: PaymentStatus.PENDING, status: FulfillmentStatus.AWAITING_PAYMENT, createdAt: { lt: staleBefore } },
    select: { id: true },
    take: BATCH,
  });
  let cancelled = 0;
  if (stale.length > 0) {
    const ids = stale.map((o) => o.id);
    const res = await db.instantOrder.updateMany({
      where: { id: { in: ids }, paymentStatus: PaymentStatus.PENDING, status: FulfillmentStatus.AWAITING_PAYMENT },
      data: { status: FulfillmentStatus.CANCELLED },
    });
    cancelled = res.count;
    if (cancelled > 0) {
      await db.orderStatusHistory.createMany({
        data: ids.map((orderId) => ({ orderId, status: FulfillmentStatus.CANCELLED, note: `Not paid within ${UNPAID_AFTER_HOURS} hours` })),
      });
    }
  }

  const tokens = await db.passwordResetToken.deleteMany({
    where: { OR: [{ expiresAt: { lt: dayAgo } }, { usedAt: { lt: dayAgo } }] },
  });

  return NextResponse.json({ cancelledUnpaidOrders: cancelled, deletedResetTokens: tokens.count });
}

export { handle as GET, handle as POST };
