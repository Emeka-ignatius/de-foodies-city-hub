import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockDb, mockCreate, mockAnnounce } = vi.hoisted(() => ({
  mockDb: {
    instantOrder: { findUnique: vi.fn(), findMany: vi.fn(), updateMany: vi.fn(), aggregate: vi.fn(), count: vi.fn() },
    menuItem: { findMany: vi.fn() },
    lead: { upsert: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() },
  },
  mockCreate: vi.fn(),
  mockAnnounce: vi.fn(),
}));
vi.mock("../../lib/db", () => ({ db: mockDb }));
vi.mock("../../lib/create-order", () => ({ createOrderOrThrow: mockCreate }));
vi.mock("../../lib/order-service", () => ({ announceOrder: mockAnnounce }));

import { normalizePhone, waLink, customerOrderMessage, chaseUnpaidMessage, shareMessage, madeToOrderMessage } from "../../lib/whatsapp";
import { getPreorderConfig } from "../../lib/preorder-config";
import { UserFacingError } from "../../lib/action-result";
import { OrderRuleError } from "../../lib/order-errors";
import { assignFoundingNumber, createPreorder, releasePreorders, saveLead, receiptEmail, saveMadeToOrderRequest } from "../../lib/preorder-service";

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.PREORDER_AREAS;
  mockDb.menuItem.findMany.mockResolvedValue([{ id: "d1", title: "Jollof Rice", basePrice: { toString: () => "3000" } }]);
  mockDb.lead.upsert.mockResolvedValue({ id: "lead1" });
  mockDb.instantOrder.updateMany.mockResolvedValue({ count: 1 });
  mockCreate.mockResolvedValue({ orderId: "o1", orderNumber: "DF-1", payable: { totalKobo: 487500 } });
});

const item = { menuItemId: "d1", quantity: 2, selectedModifiers: [] };
const ticket = { name: "Ada Obi", whatsapp: "0803 123 4567", address: "12 Allen Avenue, Ikeja", items: [item] };

describe("phone numbers", () => {
  it("turns the ways Nigerians write a number into one international form", () => {
    for (const v of ["08031234567", "0803 123 4567", "+234 803 123 4567", "2348031234567", "8031234567", "002348031234567"]) {
      expect(normalizePhone(v)).toBe("2348031234567");
    }
  });
  it("accepts a number from abroad when it starts with + or 00", () => {
    expect(normalizePhone("+44 7700 900123")).toBe("447700900123");
    expect(normalizePhone("0044 7700 900123")).toBe("447700900123");
  });
  it("rejects things that cannot be a number", () => {
    for (const v of ["", "abc", "12345", "0803123", "08031234567890", "+12"]) expect(normalizePhone(v)).toBeNull();
  });
});

describe("whatsapp messages", () => {
  it("builds a tap-to-chat link with the text encoded", () => {
    expect(waLink("2348031234567", "Hi there & more")).toBe("https://wa.me/2348031234567?text=Hi%20there%20%26%20more");
    expect(waLink(null, "x")).toBe("https://wa.me/?text=x");
  });
  it("puts everything the kitchen needs in the customer's message", () => {
    const m = customerOrderMessage({ name: "Ada", lines: [{ qty: 2, title: "Jollof Rice", extras: "Chicken" }], total: "6975", address: "12 Allen", area: "Ikeja", foundingNumber: 7, orderNumber: "DF-1" });
    expect(m).toContain("Founding order #7");
    expect(m).toContain("2× Jollof Rice (Chicken)");
    expect(m).toContain("₦6,975");
    expect(m).toContain("Deliver to: 12 Allen, Ikeja");
    expect(m).toContain("Ref: DF-1");
  });
  it("greets by first name when chasing and never promises a price it doesn't have", () => {
    const m = chaseUnpaidMessage({ name: "Ada Obi", cartSummary: "2x Jollof Rice" });
    expect(m).toContain("Hi Ada!");
    expect(m).toContain("2x Jollof Rice");
  });
  it("makes a share message that includes the link", () => {
    expect(shareMessage("https://x.test", 12)).toContain("Founding Customer #12");
    expect(shareMessage("https://x.test")).toContain("https://x.test");
  });
});

describe("settings", () => {
  it("shows nothing it wasn't told: empty settings mean no areas, no date, no founding offer", () => {
    expect(getPreorderConfig({} as NodeJS.ProcessEnv)).toEqual({ areas: [], openingNote: "", foundingSpots: 0, foundingPerk: "" });
  });
  it("reads areas, the opening note and the founding offer", () => {
    const c = getPreorderConfig({ PREORDER_AREAS: " Ikeja, Yaba ,,Lekki", OPENING_NOTE: "mid-January", FOUNDING_SPOTS: "100", FOUNDING_PERK: "Free delivery" } as unknown as NodeJS.ProcessEnv);
    expect(c).toEqual({ areas: ["Ikeja", "Yaba", "Lekki"], openingNote: "mid-January", foundingSpots: 100, foundingPerk: "Free delivery" });
  });
  it("ignores a nonsense founding-spots value", () => {
    expect(getPreorderConfig({ FOUNDING_SPOTS: "lots" } as unknown as NodeJS.ProcessEnv).foundingSpots).toBe(0);
  });
});

describe("saving a lead", () => {
  it("keeps one lead per WhatsApp number and notes what was on the ticket", async () => {
    const r = await saveLead({ name: "Ada Obi", whatsapp: "0803 123 4567", items: [item] });
    expect(r.whatsapp).toBe("2348031234567");
    const arg = mockDb.lead.upsert.mock.calls[0][0];
    expect(arg.where).toEqual({ source_whatsapp: { source: "preorder", whatsapp: "2348031234567" } });
    expect(arg.create.cartSummary).toBe("2x Jollof Rice");
    expect(arg.create.cartTotal).toBe(6000);
  });
  it("tells the person when the number is wrong, in words they can act on", async () => {
    await expect(saveLead({ name: "Ada", whatsapp: "123", items: [] })).rejects.toThrow(UserFacingError);
  });
});

describe("creating a pre-order", () => {
  it("creates a held guest order through the shared order code, with the number normalised", async () => {
    const r = await createPreorder(ticket);
    const [input, opts] = mockCreate.mock.calls[0];
    expect(input).toMatchObject({ fulfillmentType: "DELIVERY", guestPhone: "2348031234567", guestName: "Ada Obi" });
    expect(opts).toEqual({ preorder: { area: undefined } });
    expect(r.totalKobo).toBe(487500);
    expect(r.email).toBe("2348031234567@preorder.defoodiescityhub.com");
  });
  it("cancels this person's earlier unpaid pre-orders so retries don't pile up", async () => {
    await createPreorder(ticket);
    const where = mockDb.instantOrder.updateMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ isPreorder: true, guestPhone: "2348031234567", paymentStatus: "PENDING", status: "AWAITING_PAYMENT" });
    expect(where.orderNumber).toEqual({ not: "DF-1" });
  });
  it("links the lead to the order", async () => {
    await createPreorder(ticket);
    expect(mockDb.lead.upsert.mock.calls[0][0].update.orderNumber).toBe("DF-1");
  });
  it("only accepts a delivery area from the list when one is set", async () => {
    process.env.PREORDER_AREAS = "Ikeja,Yaba";
    await expect(createPreorder({ ...ticket, area: "Abuja" })).rejects.toThrow("areas we deliver to");
    await expect(createPreorder(ticket)).rejects.toThrow("areas we deliver to");
    await expect(createPreorder({ ...ticket, area: "Yaba" })).resolves.toBeTruthy();
    expect(mockCreate.mock.calls.at(-1)?.[1]).toEqual({ preorder: { area: "Yaba" } });
  });
  it("turns a sold-out dish into a message instead of an error page", async () => {
    mockCreate.mockRejectedValueOnce(new OrderRuleError("ITEM_SOLD_OUT", '"Jollof Rice" is sold out for today.', ["d1"]));
    await expect(createPreorder(ticket)).rejects.toThrow(new UserFacingError('"Jollof Rice" is sold out for today.'));
  });
  it("needs an address and at least one item", async () => {
    await expect(createPreorder({ ...ticket, address: "" })).rejects.toThrow("delivery address");
    await expect(createPreorder({ ...ticket, items: [] })).rejects.toThrow("Add something");
  });
  it("uses a real email when one is given", () => {
    expect(receiptEmail("2348031234567", "ada@x.com")).toBe("ada@x.com");
  });
});

describe("founding numbers", () => {
  it("gives the next number to a paid pre-order", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue({ isPreorder: true, preorderNumber: null });
    mockDb.instantOrder.aggregate.mockResolvedValue({ _max: { preorderNumber: 4 } });
    expect(await assignFoundingNumber("DF-1")).toBe(5);
    expect(mockDb.instantOrder.updateMany).toHaveBeenCalledWith({ where: { orderNumber: "DF-1", preorderNumber: null }, data: { preorderNumber: 5 } });
  });
  it("keeps the number an order already has", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue({ isPreorder: true, preorderNumber: 3 });
    expect(await assignFoundingNumber("DF-1")).toBe(3);
    expect(mockDb.instantOrder.updateMany).not.toHaveBeenCalled();
  });
  it("ignores ordinary orders", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue({ isPreorder: false, preorderNumber: null });
    expect(await assignFoundingNumber("DF-1")).toBeNull();
  });
  it("tries again when two payments land at once and pick the same number", async () => {
    mockDb.instantOrder.findUnique.mockResolvedValue({ isPreorder: true, preorderNumber: null });
    mockDb.instantOrder.aggregate.mockResolvedValueOnce({ _max: { preorderNumber: 4 } }).mockResolvedValueOnce({ _max: { preorderNumber: 5 } });
    mockDb.instantOrder.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    expect(await assignFoundingNumber("DF-1")).toBe(6);
  });
});

describe("opening day", () => {
  it("only releases paid, confirmed orders that are still held, and announces each", async () => {
    mockDb.instantOrder.findMany.mockResolvedValue([{ id: "a", orderNumber: "DF-A" }, { id: "b", orderNumber: "DF-B" }]);
    const r = await releasePreorders();
    expect(r).toEqual({ released: 2 });
    expect(mockDb.instantOrder.findMany.mock.calls[0][0].where).toMatchObject({ isPreorder: true, preorderHold: true, paymentStatus: "PAID", status: "CONFIRMED" });
    expect(mockDb.instantOrder.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["a", "b"] } }, data: { preorderHold: false } });
    expect(mockAnnounce).toHaveBeenCalledTimes(2);
  });
  it("can release just the ones asked for", async () => {
    mockDb.instantOrder.findMany.mockResolvedValue([{ id: "a", orderNumber: "DF-A" }]);
    await releasePreorders(["a"]);
    expect(mockDb.instantOrder.findMany.mock.calls[0][0].where.id).toEqual({ in: ["a"] });
  });
  it("does nothing when there is nothing held", async () => {
    mockDb.instantOrder.findMany.mockResolvedValue([]);
    expect(await releasePreorders()).toEqual({ released: 0 });
    expect(mockDb.instantOrder.updateMany).not.toHaveBeenCalled();
  });
});

describe("made-to-order requests (soups, stews, chicken)", () => {
  const request = { name: "Ada Obi", whatsapp: "0803 123 4567", dish: "Egusi Soup", where: "home" as const, people: "6", area: "Ikeja" };

  it("saves one request per number, with everything needed to price it, and marks it unanswered", async () => {
    await saveMadeToOrderRequest(request);
    const arg = mockDb.lead.upsert.mock.calls[0][0];
    expect(arg.where).toEqual({ source_whatsapp: { source: "soup", whatsapp: "2348031234567" } });
    expect(arg.create.note).toBe("Egusi Soup · cook at their home · for 6 people");
    expect(arg.create.area).toBe("Ikeja");
    expect(arg.update.contactedAt).toBeNull();
  });
  it("takes a stew or chicken request the same way, and keeps an amount like litres as typed", async () => {
    await saveMadeToOrderRequest({ ...request, dish: "Stew & Chicken", people: "5 litres" });
    const arg = mockDb.lead.upsert.mock.calls[0][0];
    expect(arg.where).toEqual({ source_whatsapp: { source: "soup", whatsapp: "2348031234567" } }); // same lead list as before
    expect(arg.create.note).toBe("Stew & Chicken · cook at their home · for 5 litres");
  });
  it("asks for the missing detail instead of saving half a request", async () => {
    await expect(saveMadeToOrderRequest({ ...request, dish: "" })).rejects.toThrow("which dish");
    await expect(saveMadeToOrderRequest({ ...request, whatsapp: "1234567" })).rejects.toThrow("WhatsApp number");
    expect(mockDb.lead.upsert).not.toHaveBeenCalled();
  });
  it("writes the WhatsApp message the customer sends us", () => {
    const m = madeToOrderMessage({ name: "Ada", dish: "Tomato Stew", where: "delivery", people: "8" });
    expect(m).toContain("I'd like Tomato Stew, made to order");
    expect(m).toContain("For: 8 people");
    expect(m).toContain("cook at yours and deliver");
    expect(m).toContain("market list");
  });
});
