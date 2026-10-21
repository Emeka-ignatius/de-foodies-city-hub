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

  it("throws error if PAYSTACK_SECRET_KEY is missing", async () => {
    delete process.env.PAYSTACK_SECRET_KEY;
    await expect(verifyPaystackPaymentAction("ref_123")).rejects.toThrow(
      "Paystack secret key is not configured"
    );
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
    expect(result.orderNumber).toBe("DF-1001");
    expect(mockMarkPaid).toHaveBeenCalledWith({
      orderNumber: "DF-1001",
      reference: "ref_123",
      paidKobo: 500000,
    });
  });

  it("throws error if transaction is not successful on Paystack", async () => {
    global.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        status: true,
        data: { status: "failed" },
      }),
    } as Response);

    await expect(verifyPaystackPaymentAction("ref_123")).rejects.toThrow(
      "Payment verification failed or transaction not successful"
    );
  });
});
