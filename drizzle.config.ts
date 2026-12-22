import { defineConfig } from "drizzle-kit";
import config from "./src/config/env.ts";

export default defineConfig({
  schema: "./src/database/schema/index.ts",
  out: "./src/database/migrations",
  dialect: "turso",
  dbCredentials: {
    url: config.database.tursoUrl,
    authToken: config.database.tursoAuthToken || undefined,
  },
  verbose: true,
  strict: true,
});
