import { describe, expect, it } from "vitest";
import { COLLEGES, onboardingProfileSchema, signupAuthSchema } from "./schemas";

const valid = { fullName: "Asha Rao", college: COLLEGES[0].name, skills: ["React"] };

describe("onboardingProfileSchema", () => {
  it("accepts a minimal profile and fills defaults", () => {
    const parsed = onboardingProfileSchema.parse(valid);
    expect(parsed).toMatchObject({ bio: "", pastWork: [], stage: "" });
  });

  it("coerces hours per week and enforces the range", () => {
    expect(onboardingProfileSchema.parse({ ...valid, hoursPerWeek: "12" }).hoursPerWeek).toBe(12);
    expect(onboardingProfileSchema.safeParse({ ...valid, hoursPerWeek: "81" }).success).toBe(false);
  });

  it.each([
    ["unknown college", { college: "Hogwarts" }],
    ["no skills", { skills: [] }],
    ["non-http url", { pastWork: [{ title: "X", url: "javascript:alert(1)", linkType: "Portfolio" }] }],
    ["unknown stage", { stage: "Unicorn" }],
  ])("rejects %s", (_label, override) => {
    expect(onboardingProfileSchema.safeParse({ ...valid, ...override }).success).toBe(false);
  });
});

describe("signupAuthSchema", () => {
  it("requires valid email and at least 8 character password", () => {
    expect(signupAuthSchema.safeParse({ email: "a@example.com", password: "password123" }).success).toBe(true);
    expect(signupAuthSchema.safeParse({ email: "nope", password: "password123" }).success).toBe(false);
    expect(signupAuthSchema.safeParse({ email: "a@example.com", password: "short" }).success).toBe(false);
  });
});
