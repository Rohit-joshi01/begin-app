/**
 * Re-export proxy - kept for backward compatibility.
 * All new code should import from src/database/client.ts.
 */
export { connectDB, disconnectDB } from "../../database/client.ts";
export { default } from "../../database/client.ts";
