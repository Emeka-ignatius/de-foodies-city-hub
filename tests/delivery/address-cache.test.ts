import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const rows = new Map<string, { id: string; query: string; results: unknown; updatedAt: Date }>();
vi.mock("../../lib/db", () => ({
  db: {
    addressLookup: {
      findUnique: async ({ where }: { where: { query: string } }) => rows.get(where.query) ?? null,
      update: async () => ({}),
      upsert: async ({ where, create }: { where: { query: string }; create: { results: unknown } }) => {
        rows.set(where.query, { id: where.query, query: where.query, results: create.results, updatedAt: new Date() });
        return {};
      },
    },
  },
}));

import { geocodeAddress, GEO_CACHE_MS } from "../../lib/delivery-pricing";

const google = (lat: number) =>
  ({ json: async () => ({ status: "OK", results: [{ formatted_address: "22 Rd, Festac Town, Lagos", geometry: { location: { lat, lng: 3.28 } } }] }) }) as Response;

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  rows.clear();
  vi.stubEnv("GOOGLE_MAPS_API_KEY", "test-key");
  fetchMock = vi.fn(async () => google(6.465));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("address lookups are paid for once", () => {
  it("answers a repeat search (any spacing or case) without calling Google again", async () => {
    const limit = vi.fn(async () => {});
    await geocodeAddress("22 Rd, Festac Town", { beforeGoogle: limit });
    await geocodeAddress("  22 rd   FESTAC town!", { beforeGoogle: limit });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(limit).toHaveBeenCalledTimes(1); // cached answers don't count against the visitor's search limit
  });

  it("uses the saved answer from the database (another customer, or after a restart)", async () => {
    rows.set("2 adeola odeku st victoria island", { id: "x", query: "2 adeola odeku st victoria island", results: [{ lat: 6.43, lng: 3.42, label: "Saved" }], updatedAt: new Date() });
    expect((await geocodeAddress("2 Adeola Odeku St, Victoria Island"))[0].label).toBe("Saved");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("looks an address up again once the saved answer is older than 30 days (Google's limit)", async () => {
    rows.set("9 old road ikeja", { id: "y", query: "9 old road ikeja", results: [{ lat: 1, lng: 1, label: "Stale" }], updatedAt: new Date(Date.now() - GEO_CACHE_MS - 1000) });
    expect((await geocodeAddress("9 Old Road, Ikeja"))[0].lat).toBe(6.465);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("calls Google for a different address", async () => {
    await geocodeAddress("1 First Avenue, Gwarinpa");
    await geocodeAddress("5 Second Avenue, Gwarinpa");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
