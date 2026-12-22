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

// Until MongoDB is removed, its tests use a separate database as well.
process.env.MONGO_URI = process.env.MONGO_URI_TEST || "mongodb://localhost:27017/begin_test";
