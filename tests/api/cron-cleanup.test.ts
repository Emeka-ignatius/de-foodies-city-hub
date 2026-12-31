import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockDb } = vi.hoisted(() => ({
  mockDb: {
    instantOrder: { findMany: vi.fn(), updateMany: vi.fn() },
    orderStatusHistory: { createMany: vi.fn() },
    passwordResetToken: { deleteMany: vi.fn() },
  },
}));
vi.mock("../../lib/db", () => ({ db: mockDb }));

import { GET } from "../../app/api/cron/cleanup/route";

const call = (auth?: string) =>
  GET(new Request("https://x.test/api/cron/cleanup", { headers: auth ? { authorization: auth } : {} }) as never);

describe("cron cleanup", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.unstubAllEnvs());

  it("rejects calls with no secret configured, no header, or a wrong header", async () => {
    expect((await call("Bearer anything")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "s3cret-value");
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect(mockDb.instantOrder.findMany).not.toHaveBeenCalled();
    expect(mockDb.passwordResetToken.deleteMany).not.toHaveBeenCalled();
  });

  it("closes only unpaid, awaiting-payment orders and clears old reset tokens", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret-value");
    mockDb.instantOrder.findMany.mockResolvedValue([{ id: "o1" }, { id: "o2" }]);
    mockDb.instantOrder.updateMany.mockResolvedValue({ count: 2 });
    mockDb.passwordResetToken.deleteMany.mockResolvedValue({ count: 3 });
    const res = await call("Bearer s3cret-value");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ cancelledUnpaidOrders: 2, deletedResetTokens: 3 });
    expect(mockDb.instantOrder.updateMany.mock.calls[0][0].where).toMatchObject({ paymentStatus: "PENDING", status: "AWAITING_PAYMENT" });
    expect(mockDb.instantOrder.updateMany.mock.calls[0][0].data).toEqual({ status: "CANCELLED" });
    expect(mockDb.orderStatusHistory.createMany).toHaveBeenCalledOnce();
  });
});
