import "dotenv/config";
import { z } from "zod";

/**
 * Zod schema validating critical environment variables with development defaults.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(8000),
  MONGO_URI: z.string().default("mongodb://localhost:27017/begin_db"),
  TURSO_DATABASE_URL: z.string().trim().default(""),
  TURSO_AUTH_TOKEN: z.string().trim().default(""),
  JWT_SECRET: z.string().default("default_jwt_secret_dev_only"),
  RESEND_API_KEY: z.string().default("re_dummy_dev_key"),
  EMAIL_FROM: z.string().default("onboarding@resend.dev"),
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  GOOGLE_CALLBACK_URL: z.string().default("http://localhost:8000/auth/google/callback"),
});

const parsedEnv = envSchema.parse(process.env);

// Local SQLite file, for development only. Production gets no fallback, so a
// missing URL can never quietly write real data to a file on the server, and
// tests get none, so they can never touch your development data.
const defaultTursoUrl = parsedEnv.NODE_ENV === "development" ? "file:local.db" : "";

/**
 * Interface describing database connection settings.
 */
export interface DatabaseConfig {
  mongoUri: string;
  tursoUrl: string;
  tursoAuthToken: string;
}

/**
 * Interface describing JWT authentication session settings.
 */
export interface JwtConfig {
  secret: string;
  expiresIn: string;
}

/**
 * Interface describing transactional email service settings (Resend API).
 */
export interface EmailConfig {
  resendApiKey: string;
  from: string;
}

/**
 * Interface describing Google OAuth 2.0 credentials and redirection callback.
 */
export interface GoogleAuthConfig {
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
}

/**
 * Interface describing file upload size and handling boundaries.
 */
export interface UploadsConfig {
  maxFileSizeBytes: number;
}

/**
 * Root application configuration shape.
 */
export interface AppConfig {
  env: string;
  port: number;
  database: DatabaseConfig;
  jwt: JwtConfig;
  email: EmailConfig;
  googleAuth: GoogleAuthConfig;
  uploads: UploadsConfig;
}

/**
 * Centralized environment configuration.
 * Exposes strongly typed and validated configuration properties.
 */
export const config: AppConfig = {
  env: parsedEnv.NODE_ENV,
  port: parsedEnv.PORT,

  database: {
    mongoUri: parsedEnv.MONGO_URI,
    tursoUrl: parsedEnv.TURSO_DATABASE_URL || defaultTursoUrl,
    tursoAuthToken: parsedEnv.TURSO_AUTH_TOKEN,
  },

  jwt: {
    secret: parsedEnv.JWT_SECRET,
    expiresIn: "7d",
  },

  email: {
    resendApiKey: parsedEnv.RESEND_API_KEY,
    from: parsedEnv.EMAIL_FROM,
  },

  googleAuth: {
    clientId: parsedEnv.GOOGLE_CLIENT_ID,
    clientSecret: parsedEnv.GOOGLE_CLIENT_SECRET,
    callbackUrl: parsedEnv.GOOGLE_CALLBACK_URL,
  },

  uploads: {
    maxFileSizeBytes: 5 * 1024 * 1024, // 5 MB
  },
};

export default config;
