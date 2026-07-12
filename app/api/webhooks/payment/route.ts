import { NextRequest, NextResponse } from "next/server";
import { createHmac } from "crypto";
import { db } from "../../../../lib/db";
import { PaymentStatus, FulfillmentStatus } from "@prisma/client";

export function verifyPaystackSignature(rawBody: string, signature: string): boolean {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return false;
  const hash = createHmac("sha512", secret).update(rawBody).digest("hex");
  return hash === signature;
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-paystack-signature") ?? "";

  if (!verifyPaystackSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let body: any;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  // Only process charge.success events
  if (body.event !== "charge.success") {
    return NextResponse.json({ status: "ignored", event: body.event });
  }

  const transactionRef = body.data?.reference as string | undefined;
  const orderNumber = body.data?.metadata?.orderNumber as string | undefined;

  if (!transactionRef || !orderNumber) {
    return NextResponse.json(
      { error: "Missing payment reference or orderNumber" },
      { status: 400 }
    );
  }

  try {
    const result = await db.$transaction(async (tx: any) => {
      const updated = await tx.instantOrder.updateMany({
        where: {
          orderNumber,
          paymentStatus: PaymentStatus.PENDING,
          status: FulfillmentStatus.AWAITING_PAYMENT,
        },
        data: {
          paymentStatus: PaymentStatus.PAID,
          status: FulfillmentStatus.CONFIRMED,
          paymentReference: transactionRef,
        },
      });
      return updated;
    });

    // result.count === 0 means already processed (idempotent replay)
    return NextResponse.json({
      status: "success",
      processed: result.count,
    });
  } catch (err: unknown) {
    if (
      err instanceof Error &&
      (err.message.includes("Unique constraint") ||
        err.message.includes("paymentReference"))
    ) {
      return NextResponse.json({
        status: "duplicate",
        message: "Already processed",
      });
    }
    throw err;
  }
}
