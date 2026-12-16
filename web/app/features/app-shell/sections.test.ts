import { describe, expect, it } from "vitest";
import { activeDockId, sectionKey, slideDirection } from "./sections";

describe("activeDockId", () => {
  it.each([
    ["/app", "today"],
    ["/app/", "today"],
    ["/app/people", "people"],
    ["/app/people/665f1c2b9a1e4b0012345678", "people"],
    ["/app/open-calls", "open-calls"],
    ["/app/notifications/", "notifications"],
  ])("%s -> %s", (path, id) => {
    expect(activeDockId(path)).toBe(id);
  });

  it("does not match lookalike paths or pages outside the dock", () => {
    expect(activeDockId("/app/peoplex")).toBeNull();
    expect(activeDockId("/app/profile")).toBeNull();
    expect(activeDockId("/dashboard")).toBeNull();
  });
});

describe("sectionKey", () => {
  it("keeps the same key when moving inside a section", () => {
    expect(sectionKey("/app/people")).toBe(sectionKey("/app/people/abc"));
  });

  it("gives pages outside the dock their own key", () => {
    expect(sectionKey("/app/profile")).toBe("/app/profile");
    expect(sectionKey("/app/profile/")).toBe("/app/profile");
  });
});

describe("slideDirection", () => {
  it("follows dock order", () => {
    expect(slideDirection("today", "people")).toBe(1);
    expect(slideDirection("messages", "people")).toBe(-1);
  });

  it("fades only when a section is not in the dock or nothing changed", () => {
    expect(slideDirection("people", "/app/profile")).toBe(0);
    expect(slideDirection("/app/profile", "today")).toBe(0);
    expect(slideDirection("people", "people")).toBe(0);
  });
});
