import { describe, it, expect, vi, beforeEach } from "vitest";
import { verifyPaystackSignature, POST } from "../../app/api/webhooks/payment/route";
import { GET as getKitchenStream } from "../../app/api/kitchen/stream/route";
import { createHmac } from "crypto";
import { NextRequest } from "next/server";
import { Role } from "@prisma/client";

// Mock auth
const mockAuth = vi.fn();
vi.mock("../../auth", () => ({
  auth: () => mockAuth(),
}));

// Mock shared order service (DB logic is covered in tests/orders/order-service.test.ts)
const mockMarkPaid = vi.fn();
vi.mock("../../lib/order-service", () => ({
  markOrderPaid: (...args: unknown[]) => mockMarkPaid(...args),
}));

// Which branch a staff member works at (null = every branch)
vi.mock("../../lib/staff-branch", () => ({ staffBranchId: async () => null }));

const mockActivate = vi.fn();
vi.mock("../../lib/subscription-service", () => ({
  activateFromPayment: (...args: unknown[]) => mockActivate(...args),
}));

describe("Paystack Webhook & Kitchen SSE Stream", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.PAYSTACK_SECRET_KEY = "test_secret_key";
  });

  describe("verifyPaystackSignature", () => {
    it("returns true for valid HMAC-SHA512 signature", () => {
      const payload = JSON.stringify({ event: "charge.success", data: { reference: "ref123" } });
      const validSig = createHmac("sha512", "test_secret_key").update(payload).digest("hex");
      expect(verifyPaystackSignature(payload, validSig)).toBe(true);
    });

    it("returns false for invalid signature", () => {
      const payload = JSON.stringify({ event: "charge.success" });
      expect(verifyPaystackSignature(payload, "invalid_signature")).toBe(false);
    });
  });

  describe("POST /api/webhooks/payment", () => {
    it("rejects request with invalid signature with 401", async () => {
      const req = new NextRequest("http://localhost/api/webhooks/payment", {
        method: "POST",
        body: JSON.stringify({ event: "charge.success" }),
        headers: { "x-paystack-signature": "bad-sig" },
      });

      const res = await POST(req);
      expect(res.status).toBe(401);
    });

    it("successfully transitions AWAITING_PAYMENT order on valid charge.success", async () => {
      const payload = JSON.stringify({
        event: "charge.success",
        data: {
          reference: "pay_ref_001",
          metadata: { orderNumber: "DF-999" },
        },
      });
      const validSig = createHmac("sha512", "test_secret_key").update(payload).digest("hex");

      mockMarkPaid.mockResolvedValueOnce({ processed: 1 });

      const req = new NextRequest("http://localhost/api/webhooks/payment", {
        method: "POST",
        body: payload,
        headers: { "x-paystack-signature": validSig },
      });

      const res = await POST(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.status).toBe("success");
      expect(json.processed).toBe(1);
      expect(mockMarkPaid).toHaveBeenCalledWith(
        expect.objectContaining({ orderNumber: "DF-999", reference: "pay_ref_001" })
      );
    });

    it("returns processed: 0 on idempotent replay of already confirmed order", async () => {
      const payload = JSON.stringify({
        event: "charge.success",
        data: {
          reference: "pay_ref_001",
          metadata: { orderNumber: "DF-999" },
        },
      });
      const validSig = createHmac("sha512", "test_secret_key").update(payload).digest("hex");

      // updateMany matched 0 rows because it was already PAID/CONFIRMED
      mockMarkPaid.mockResolvedValueOnce({ processed: 0 });

      const req = new NextRequest("http://localhost/api/webhooks/payment", {
        method: "POST",
        body: payload,
        headers: { "x-paystack-signature": validSig },
      });

      const res = await POST(req);
      const json = await res.json();

      expect(res.status).toBe(200);
      expect(json.processed).toBe(0);
    });
  });

  describe("GET /api/kitchen/stream", () => {
    it("returns 403 when unauthenticated", async () => {
      mockAuth.mockResolvedValueOnce(null);
      const req = new NextRequest("http://localhost/api/kitchen/stream");
      const res = await getKitchenStream(req);
      expect(res.status).toBe(403);
    });

    it("returns 403 when authenticated as CUSTOMER", async () => {
      mockAuth.mockResolvedValueOnce({ user: { id: "u1", role: Role.CUSTOMER } });
      const req = new NextRequest("http://localhost/api/kitchen/stream");
      const res = await getKitchenStream(req);
      expect(res.status).toBe(403);
    });

    it("returns 200 event stream when authenticated as KITCHEN_STAFF", async () => {
      mockAuth.mockResolvedValueOnce({ user: { id: "u2", role: Role.KITCHEN_STAFF } });
      const req = new NextRequest("http://localhost/api/kitchen/stream");
      const res = await getKitchenStream(req);
      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toBe("text/event-stream");
    });
  });
});
