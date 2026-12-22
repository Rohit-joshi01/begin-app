import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["tests/setup.ts"],
    include: [
      "tests/auth-onboarding.test.ts",
      "tests/people.test.ts",
      "tests/turso.test.ts",
      "tests/schema.test.ts",
      "tests/testDb.test.ts",
      "tests/auth-turso.test.ts",
      "tests/copy-from-mongo.test.ts",
      "shared/schemas.test.ts",
    ],
  },
});
