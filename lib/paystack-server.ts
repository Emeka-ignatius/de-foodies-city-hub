/** Server-only Paystack calls (uses the secret key). */

/**
 * - success: the card was charged.
 * - failed:  Paystack definitively declined it (safe to retry later).
 * - unknown: we can't tell (timeout, 5xx, pending/ongoing). The money may or may not have moved,
 *            so the caller must check by reference before ever charging again.
 * - config:  our own setup is wrong (missing/invalid key). Nothing was charged and it isn't the customer's fault.
 */
export type ChargeOutcome = "success" | "failed" | "unknown" | "config";

export interface ChargeResult {
  outcome: ChargeOutcome;
  reference: string;
  message: string;
}

const BASE = "https://api.paystack.co";

/** Charges a customer's saved card authorization. Never throws. */
export async function chargeAuthorization(p: {
  authorizationCode: string;
  email: string;
  amountKobo: number;
  reference: string;
  metadata?: Record<string, unknown>;
}): Promise<ChargeResult> {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return { outcome: "config", reference: p.reference, message: "Paystack secret key is not configured" };

  let res: Response;
  try {
    res = await fetch(`${BASE}/transaction/charge_authorization`, {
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
      signal: AbortSignal.timeout(20_000),
    });
  } catch (err) {
    // The request may have reached Paystack even though we never saw the answer.
    return { outcome: "unknown", reference: p.reference, message: err instanceof Error ? err.message : "Network error" };
  }

  const json = await res.json().catch(() => null);
  const reference: string = json?.data?.reference ?? p.reference;
  const message: string = json?.data?.gateway_response ?? json?.message ?? "Charge failed";

  if (res.status === 401 || res.status === 403) return { outcome: "config", reference, message };
  if (res.status >= 500 || json === null) return { outcome: "unknown", reference, message };
  if (!res.ok || json.status !== true) return { outcome: "failed", reference, message };

  switch (json.data?.status) {
    case "success":
      return { outcome: "success", reference, message };
    case "failed":
    case "reversed":
    case "abandoned":
      return { outcome: "failed", reference, message };
    default:
      // pending / ongoing / queued / send_otp …: not settled yet.
      return { outcome: "unknown", reference, message };
  }
}

export type VerifyState = "success" | "failed" | "pending" | "not_found" | "error";

/** Looks a transaction up by our own reference. Used to settle "did that charge really happen?". */
export async function verifyTransaction(reference: string): Promise<VerifyState> {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return "error";
  try {
    const res = await fetch(`${BASE}/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 404) return "not_found";
    if (!res.ok) return "error";
    const json = await res.json().catch(() => null);
    if (!json?.status) return json?.message?.toLowerCase().includes("not found") ? "not_found" : "error";
    switch (json.data?.status) {
      case "success":
        return "success";
      case "failed":
      case "reversed":
      case "abandoned":
        return "failed";
      default:
        return "pending";
    }
  } catch {
    return "error";
  }
}

export type RefundOutcome = "accepted" | "failed" | "unknown" | "config";

/**
 * Asks Paystack to refund a whole transaction back to the customer's card/bank. Never throws.
 * "accepted" means Paystack took the request (it then processes it, which can take a few days);
 * "unknown" means we couldn't tell, so check the Paystack dashboard before retrying.
 */
export async function refundTransaction(reference: string, note?: string): Promise<{ outcome: RefundOutcome; message: string }> {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return { outcome: "config", message: "Paystack secret key is not configured" };
  try {
    const res = await fetch(`${BASE}/refund`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({ transaction: reference, merchant_note: note?.slice(0, 200) }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    const json = await res.json().catch(() => null);
    const message: string = json?.message ?? "Refund request failed";
    if (res.status === 401 || res.status === 403) return { outcome: "config", message };
    if (res.status >= 500 || json === null) return { outcome: "unknown", message };
    if (!res.ok || json.status !== true) return { outcome: "failed", message };
    if (json.data?.status === "failed") return { outcome: "failed", message: "Paystack could not process the refund" };
    return { outcome: "accepted", message };
  } catch (err) {
    return { outcome: "unknown", message: err instanceof Error ? err.message : "Network error" };
  }
}
