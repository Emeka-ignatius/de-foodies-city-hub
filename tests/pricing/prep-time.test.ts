import { describe, expect, it } from "vitest";
import { PREP_LINE, PREP_RANGE, prepWindowText } from "../../lib/prep-time";

describe("prep time promise", () => {
  it("says 45–60 mins everywhere it is quoted", () => {
    expect(PREP_RANGE).toBe("45–60 mins");
    expect(PREP_LINE).toContain("45–60 mins");
  });

  it("starts at the full window and counts down", () => {
    expect(prepWindowText(0)).toBe("45–60 mins");
    expect(prepWindowText(20)).toBe("25–40 mins");
  });

  it("never counts into the past", () => {
    expect(prepWindowText(50)).toBe("under 10 mins");
    expect(prepWindowText(58)).toBe("under 5 mins");
    expect(prepWindowText(75)).toBe("almost ready");
    expect(prepWindowText(-3)).toBe("45–60 mins");
  });
});
