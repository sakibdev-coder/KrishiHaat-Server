import "dotenv/config";
import { z } from "zod";

const optionalCredential = z.string().trim().optional().transform((value) => value || undefined);
const optionalAdminEmail = z.preprocess(
  (value) => value === "" ? undefined : value,
  z.string().email().optional(),
);
const optionalAdminPassword = z.preprocess(
  (value) => value === "" ? undefined : value,
  z.string().min(12).optional(),
);

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  API_BASE_URL: z.string().url().optional(),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  BETTER_AUTH_SECRET: z.string()
    .min(32, "BETTER_AUTH_SECRET must be at least 32 characters")
    .refine((value) => value !== "replace-with-at-least-32-random-characters", "Generate a private BETTER_AUTH_SECRET."),
  BETTER_AUTH_API_KEY: optionalCredential,
  GOOGLE_CLIENT_ID: optionalCredential,
  GOOGLE_CLIENT_SECRET: optionalCredential,
  ADMIN_EMAIL: optionalAdminEmail,
  ADMIN_PASSWORD: optionalAdminPassword,
  ADMIN_NAME: z.string().trim().min(1).default("KrishiHaat Admin"),
  SSLCOMMERZ_STORE_ID: optionalCredential,
  SSLCOMMERZ_STORE_PASSWORD: optionalCredential,
  SSLCOMMERZ_MODE: z.enum(["sandbox", "production"]).default("sandbox"),
  GEMINI_API_KEY: optionalCredential,
  GEMINI_MODEL: z.string().trim().min(1).default("gemini-3.5-flash-lite"),
}).superRefine((value, context) => {
  if (Boolean(value.SSLCOMMERZ_STORE_ID) !== Boolean(value.SSLCOMMERZ_STORE_PASSWORD)) {
    context.addIssue({
      code: "custom",
      path: ["SSLCOMMERZ_STORE_PASSWORD"],
      message: "Set both SSLCommerz credentials, or leave both unset.",
    });
  }
  if (Boolean(value.ADMIN_EMAIL) !== Boolean(value.ADMIN_PASSWORD)) {
    context.addIssue({
      code: "custom",
      path: ["ADMIN_PASSWORD"],
      message: "Set both ADMIN_EMAIL and ADMIN_PASSWORD to bootstrap the admin account.",
    });
  }
  if (Boolean(value.GOOGLE_CLIENT_ID) !== Boolean(value.GOOGLE_CLIENT_SECRET)) {
    context.addIssue({
      code: "custom",
      path: ["GOOGLE_CLIENT_SECRET"],
      message: "Set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable Google sign-in.",
    });
  }
  if (value.NODE_ENV === "production") {
    if (!value.API_BASE_URL || new URL(value.API_BASE_URL).protocol !== "https:") {
      context.addIssue({
        code: "custom",
        path: ["API_BASE_URL"],
        message: "Production requires an HTTPS API_BASE_URL for payment callbacks.",
      });
    }
    if (new URL(value.WEB_ORIGIN).protocol !== "https:") {
      context.addIssue({
        code: "custom",
        path: ["WEB_ORIGIN"],
        message: "Production requires an HTTPS WEB_ORIGIN.",
      });
    }
  }
});

const result = envSchema.safeParse(process.env);
if (!result.success) {
  const problems = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
  throw new Error(`Invalid API environment:\n${problems.join("\n")}`);
}

export const env = {
  ...result.data,
  API_BASE_URL: result.data.API_BASE_URL ?? `http://localhost:${result.data.PORT}`,
};
