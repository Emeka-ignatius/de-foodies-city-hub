/** Server-only Paystack calls (uses the secret key). */

export interface ChargeResult {
  ok: boolean;
  reference: string;
  message: string;
}

/** Charges a customer's saved card authorization. Never throws: a network error is a failed charge. */
export async function chargeAuthorization(p: {
  authorizationCode: string;
  email: string;
  amountKobo: number;
  reference: string;
  metadata?: Record<string, unknown>;
}): Promise<ChargeResult> {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return { ok: false, reference: p.reference, message: "Paystack secret key is not configured" };

  try {
    const res = await fetch("https://api.paystack.co/transaction/charge_authorization", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        authorization_code: p.authorizationCode,
        email: p.email,
        amount: p.amountKobo,
        reference: p.reference,
        metadata: p.metadata ?? {},
      }),
      cache: "no-store",
    });
    const json = await res.json().catch(() => ({}));
    const success = res.ok && json?.status === true && json?.data?.status === "success";
    return {
      ok: success,
      reference: json?.data?.reference ?? p.reference,
      message: json?.data?.gateway_response ?? json?.message ?? "Charge failed",
    };
  } catch (err) {
    return { ok: false, reference: p.reference, message: err instanceof Error ? err.message : "Network error" };
  }
}
