import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { chargeAuthorization, verifyTransaction } from "../../lib/paystack-server";

const input = { authorizationCode: "AUTH_1", email: "a@x.com", amountKobo: 1000, reference: "REF1" };

function respond(status: number, body: unknown) {
  global.fetch = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response);
}

describe("chargeAuthorization classification", () => {
  beforeEach(() => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_x";
  });
  afterEach(() => vi.restoreAllMocks());

  it("success only when Paystack says the transaction succeeded", async () => {
    respond(200, { status: true, data: { status: "success", reference: "REF1" } });
    expect((await chargeAuthorization(input)).outcome).toBe("success");
  });

  it("a declined card is a definite failure", async () => {
    respond(200, { status: true, data: { status: "failed", gateway_response: "Insufficient Funds" } });
    const r = await chargeAuthorization(input);
    expect(r.outcome).toBe("failed");
    expect(r.message).toBe("Insufficient Funds");
  });

  it("a 4xx rejection (e.g. invalid authorization) is a definite failure", async () => {
    respond(400, { status: false, message: "Authorization is invalid" });
    expect((await chargeAuthorization(input)).outcome).toBe("failed");
  });

  it("pending / ongoing is NOT treated as failure: the outcome is unknown", async () => {
    respond(200, { status: true, data: { status: "ongoing" } });
    expect((await chargeAuthorization(input)).outcome).toBe("unknown");
  });

  it("a 5xx or unreadable response is unknown, never a failure", async () => {
    respond(502, null);
    expect((await chargeAuthorization(input)).outcome).toBe("unknown");
  });

  it("a network error / timeout is unknown (the request may have reached Paystack)", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("timeout"));
    expect((await chargeAuthorization(input)).outcome).toBe("unknown");
  });

  it("an invalid secret key (401) is our configuration problem, not a failed card", async () => {
    respond(401, { status: false, message: "Invalid key" });
    expect((await chargeAuthorization(input)).outcome).toBe("config");
  });

  it("a missing secret key is a configuration problem", async () => {
    delete process.env.PAYSTACK_SECRET_KEY;
    expect((await chargeAuthorization(input)).outcome).toBe("config");
  });
});

describe("verifyTransaction", () => {
  beforeEach(() => {
    process.env.PAYSTACK_SECRET_KEY = "sk_test_x";
  });
  afterEach(() => vi.restoreAllMocks());

  it.each([
    [200, { status: true, data: { status: "success" } }, "success"],
    [200, { status: true, data: { status: "failed" } }, "failed"],
    [200, { status: true, data: { status: "abandoned" } }, "failed"],
    [200, { status: true, data: { status: "pending" } }, "pending"],
    [404, { status: false, message: "Transaction reference not found" }, "not_found"],
    [500, null, "error"],
  ])("HTTP %i %j -> %s", async (code, body, expected) => {
    respond(code as number, body);
    expect(await verifyTransaction("REF1")).toBe(expected);
  });

  it("a network error is 'error', so callers wait instead of guessing", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("offline"));
    expect(await verifyTransaction("REF1")).toBe("error");
  });
});
