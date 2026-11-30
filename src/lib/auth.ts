import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { authPrisma } from "@/lib/auth-prisma";
import { getAuthTrustedOrigins } from "@/lib/auth-trusted-origins";

if (!process.env.BETTER_AUTH_SECRET || process.env.BETTER_AUTH_SECRET.length < 32) {
  throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters");
}

const authBaseURL = process.env.BETTER_AUTH_URL || (process.env.NODE_ENV === "production" ? undefined : "http://localhost:3000");
if (!authBaseURL) throw new Error("BETTER_AUTH_URL is required in production.");
const trustedOrigins = getAuthTrustedOrigins(authBaseURL, process.env.NODE_ENV === "production");

export const auth = betterAuth({
  appName: "TIKÉT",
  baseURL: authBaseURL,
  trustedOrigins,
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(authPrisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 12,
    maxPasswordLength: 128,
    requireEmailVerification: false,
  },
  user: {
    additionalFields: {
      systemRole: { type: "string", required: false, defaultValue: "USER", input: false },
      phone: { type: "string", required: false, input: true },
      banned: { type: "boolean", required: false, defaultValue: false, input: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 60 * 5 },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    modelName: "RateLimit",
    window: 60,
    max: 30,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 5 },
    },
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" },
  },
});
