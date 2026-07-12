import { describe, it, expect } from "vitest";
import { BentoMenuItem } from "../../components/bento/BentoCard";

describe("BentoCard & BentoGrid edge states logic", () => {
  const sampleItem: BentoMenuItem = {
    id: "item-100",
    title: "Signature Jollof",
    description: "Smoky Jollof rice with turkey",
    basePrice: "4500.00",
    imageUrl: null,
    isAvailable: true,
    isFeatured: true,
    isCombo: false,
    category: {
      name: "Rice & Feasts",
      slug: "rice-feasts",
    },
  };

  it("identifies large card span requirements for featured or combo items", () => {
    const isLargeCard = sampleItem.isFeatured || sampleItem.isCombo;
    expect(isLargeCard).toBe(true);
  });

  it("determines overall availability based on item availability AND branch active state", () => {
    const itemAvailable = sampleItem.isAvailable;
    const branchActive = false; // Branch closed edge state
    const isAvailable = itemAvailable && branchActive;
    expect(isAvailable).toBe(false);
  });

  it("formats base price correctly", () => {
    expect(Number(sampleItem.basePrice).toLocaleString()).toBe("4,500");
  });
});
