import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/auth-onboarding.test.ts", "tests/people.test.ts", "tests/turso.test.ts", "tests/schema.test.ts", "shared/schemas.test.ts"],
  },
});
