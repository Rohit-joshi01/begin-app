import { describe, expect, it } from "vitest";
import { getInitials } from "./initials";

describe("getInitials", () => {
  it("uses the first two words of the name", () => {
    expect(getInitials("asha  rao kumar", "x@example.com")).toBe("AR");
  });

  it("uses the first two letters of a single name", () => {
    expect(getInitials("Asha", "x@example.com")).toBe("AS");
  });

  it("falls back to the email", () => {
    expect(getInitials("   ", "zed@example.com")).toBe("ZE");
  });
});
