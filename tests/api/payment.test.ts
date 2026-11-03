import { describe, it, expect, vi, beforeEach } from "vitest";
import { verifyPaystackPaymentAction } from "../../actions/orders";

const mockMarkPaid = vi.fn();

vi.mock("../../lib/order-service", () => ({
  markOrderPaid: (...args: unknown[]) => mockMarkPaid(...args),
}));

vi.mock("../../lib/db", () => ({ db: {} }));

describe("verifyPaystackPaymentAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.PAYSTACK_SECRET_KEY = "sk_test_mock_secret";
  });

  it("reports UNAVAILABLE if PAYSTACK_SECRET_KEY is missing", async () => {
    delete process.env.PAYSTACK_SECRET_KEY;
    const res = await verifyPaystackPaymentAction("ref_123");
    // Our misconfiguration must not read to the customer like a declined payment.
    expect(res).toMatchObject({ success: false, code: "UNAVAILABLE" });
  });

  it("successfully verifies payment and updates order", async () => {
    const mockPaystackResponse = {
      status: true,
      message: "Verification successful",
      data: {
        status: "success",
        reference: "ref_123",
        amount: 500000,
        metadata: { orderNumber: "DF-1001" },
      },
    };

    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => mockPaystackResponse,
    } as Response);

    mockMarkPaid.mockResolvedValueOnce({ processed: 1 });

    const result = await verifyPaystackPaymentAction("ref_123");

    expect(result.success).toBe(true);
    if (!result.success) throw new Error("expected success");
    expect(result.orderNumber).toBe("DF-1001");
    expect(mockMarkPaid).toHaveBeenCalledWith({
      orderNumber: "DF-1001",
      reference: "ref_123",
      paidKobo: 500000,
    });
  });

  it("returns NOT_CONFIRMED when Paystack does not report success", async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ status: true, data: { status: "failed" } }),
    } as Response);

    const res = await verifyPaystackPaymentAction("ref_123");
    expect(res).toMatchObject({ success: false, code: "NOT_CONFIRMED" });
  });

  it("says UNAVAILABLE (never 'failed') when Paystack can't be reached: the customer may well have paid", async () => {
    global.fetch = vi.fn().mockRejectedValueOnce(new Error("offline"));
    expect(await verifyPaystackPaymentAction("ref_123")).toMatchObject({ success: false, code: "UNAVAILABLE" });

    global.fetch = vi.fn().mockResolvedValueOnce({ ok: false, status: 502, statusText: "Bad Gateway" } as Response);
    expect(await verifyPaystackPaymentAction("ref_123")).toMatchObject({ success: false, code: "UNAVAILABLE" });
  });

  it("returns AMOUNT_MISMATCH when the paid amount differs from the order total", async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ status: true, data: { status: "success", reference: "r", amount: 100, metadata: { orderNumber: "DF-1" } } }),
    } as Response);
    mockMarkPaid.mockRejectedValueOnce(new Error("Paid amount does not match order total"));
    expect(await verifyPaystackPaymentAction("r")).toMatchObject({ success: false, code: "AMOUNT_MISMATCH" });
  });
});
