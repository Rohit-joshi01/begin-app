/**
 * Runs before every test file, and before the app reads its settings.
 *
 * Replaces the database settings from .env so tests can never reach a real
 * database. Values set here win, because dotenv does not overwrite them.
 */

process.env.NODE_ENV = "test";

// No Turso database by default. Tests open their own with startTestDb().
process.env.TURSO_DATABASE_URL = "";
process.env.TURSO_AUTH_TOKEN = "";

// Only the one-time copy command still uses MongoDB, and no test connects to it.
process.env.MONGO_URI = "";
