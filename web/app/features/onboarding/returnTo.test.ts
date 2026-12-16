import { describe, expect, it } from "vitest";
import { sanitizeReturnTo } from "./returnTo";

describe("sanitizeReturnTo", () => {
  it.each([
    ["/app", "/app"],
    ["/app/people", "/app/people"],
    [null, "/app"],
    ["", "/app"],
    ["/apple", "/app"],
    ["/login", "/app"],
    ["https://evil.example/app", "/app"],
    ["//evil.example/app", "/app"],
  ])("%s -> %s", (input, expected) => {
    expect(sanitizeReturnTo(input)).toBe(expected);
  });
});
