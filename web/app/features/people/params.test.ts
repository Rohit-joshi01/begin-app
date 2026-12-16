import { describe, expect, it } from "vitest";
import {
  emptyMessage,
  joinParts,
  linkDomain,
  normalizeQuery,
  parsePeopleParams,
  peopleSearch,
  personInitials,
} from "./params";

describe("people params", () => {
  it("parses the tab and query, defaulting to My campus", () => {
    expect(parsePeopleParams(new URL("http://x/app/people"))).toEqual({ tab: "campus", q: "" });
    expect(parsePeopleParams(new URL("http://x/app/people?tab=nearby&q=%20fig%20%20ma%20"))).toEqual({
      tab: "nearby",
      q: "fig ma",
    });
    expect(parsePeopleParams(new URL("http://x/app/people?tab=bogus")).tab).toBe("campus");
  });

  it("caps the query at 50 characters", () => {
    expect(normalizeQuery("x".repeat(80))).toHaveLength(50);
  });

  it("builds compact search strings", () => {
    expect(peopleSearch({ tab: "campus", q: "" })).toBe("");
    expect(peopleSearch({ tab: "city", q: "dev patel" })).toBe("?tab=city&q=dev+patel");
  });

  it("uses the Nearby-specific empty message", () => {
    expect(emptyMessage("nearby", "")).toBe("No other campuses in your city yet");
    expect(emptyMessage("campus", "")).toBe("No one here yet");
    expect(emptyMessage("nearby", "fig")).toBe("No one matches “fig” here.");
  });
});

describe("display helpers", () => {
  it.each([
    ["https://www.sana.dev/fest", "sana.dev"],
    ["http://github.com/x", "github.com"],
    ["", null],
    ["javascript:alert(1)", null],
    ["not a url", null],
  ])("linkDomain(%j) -> %j", (link, expected) => {
    expect(linkDomain(link)).toBe(expected);
  });

  it("makes initials", () => {
    expect(personInitials("Sana Qureshi")).toBe("SQ");
    expect(personInitials("Sana")).toBe("SA");
    expect(personInitials("  ")).toBe("?");
  });

  it("joins only the parts that exist", () => {
    expect(joinParts("Final year", "", "IIT Delhi")).toBe("Final year, IIT Delhi");
  });
});
