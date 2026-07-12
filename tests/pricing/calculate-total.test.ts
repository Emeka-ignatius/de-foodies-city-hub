import { describe, it, expect } from "vitest";
import { calculateOrderTotal } from "../../lib/pricing";

describe("Server-Side Price Calculation", () => {
  it("calculates exact total with base price and modifier deltas", () => {
    const total = calculateOrderTotal([
      {
        basePrice: "4500.00",
        quantity: 2,
        selectedModifiers: [{ priceDelta: "500.00" }, { priceDelta: "300.00" }],
      },
    ]);
    expect(total).toBe("10600.00");
  });

  it("calculates exact total for multiple distinct items", () => {
    const total = calculateOrderTotal([
      {
        basePrice: "3000.50",
        quantity: 1,
        selectedModifiers: [],
      },
      {
        basePrice: "1200.25",
        quantity: 3,
        selectedModifiers: [{ priceDelta: "150.00" }],
      },
    ]);
    // 3000.50 * 1 = 3000.50
    // (1200.25 + 150.00) * 3 = 1350.25 * 3 = 4050.75
    // Total = 7051.25
    expect(total).toBe("7051.25");
  });
});
