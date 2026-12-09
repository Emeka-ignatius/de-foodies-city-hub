import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { markOrderPaid } from "../../../../lib/order-service";
import { activateFromPayment } from "../../../../lib/subscription-service";
import { paidTowardOrderKobo } from "../../../../lib/paystack-amount";

export function verifyPaystackSignature(rawBody: string, signature: string): boolean {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return false;
  if (!/^[0-9a-f]{128}$/i.test(signature)) return false;
  const expected = createHmac("sha512", secret).update(rawBody).digest();
  // Constant-time: a plain === leaks, byte by byte, how much of a forged signature was right.
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

// Paystack events are a few KB. Anything far bigger is not from Paystack.
const MAX_BODY_BYTES = 256 * 1024;

export async function POST(req: NextRequest) {
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  const rawBody = await req.text();
  if (Buffer.byteLength(rawBody) > MAX_BODY_BYTES) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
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
  if (body?.event !== "charge.success") {
    return NextResponse.json({ status: "ignored" });
  }

  const transactionRef = body.data?.reference as string | undefined;
  const orderNumber = body.data?.metadata?.orderNumber as string | undefined;
  const cycleId = body.data?.metadata?.cycleId as string | undefined;

  // Meal-prep first payment: confirm the subscription (same function the client verify uses).
  if (transactionRef && cycleId) {
    try {
      const result = await activateFromPayment({
        cycleId,
        reference: transactionRef,
        paidKobo: paidTowardOrderKobo(body.data),
        authorization: body.data?.authorization,
        email: body.data?.customer?.email,
      });
      return NextResponse.json({ status: "success", processed: result.processed });
    } catch (err: unknown) {
      if (err instanceof Error && err.message.includes("Paid amount does not match")) {
        return NextResponse.json({ error: err.message }, { status: 422 });
      }
      throw err;
    }
  }

  if (!transactionRef || !orderNumber) {
    return NextResponse.json(
      { error: "Missing payment reference or orderNumber" },
      { status: 400 }
    );
  }

  try {
    // result.processed === 0 means already processed (idempotent replay)
    const result = await markOrderPaid({
      orderNumber,
      reference: transactionRef,
      paidKobo: paidTowardOrderKobo(body.data),
    });
    return NextResponse.json({ status: "success", processed: result.processed });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes("Paid amount does not match")) {
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    if (
      err instanceof Error &&
      (err.message.includes("Unique constraint") || err.message.includes("paymentReference"))
    ) {
      return NextResponse.json({ status: "duplicate", message: "Already processed" });
    }
    throw err;
  }
}
