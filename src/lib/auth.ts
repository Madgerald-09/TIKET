import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import nodemailer from "nodemailer";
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
    requireEmailVerification: true,
    sendResetPassword: async ({ user, url }) => {
      const gmailUser = process.env.GMAIL_USER;
      const gmailAppPassword = process.env.GMAIL_APP_PASSWORD;
      if (!gmailUser || !gmailAppPassword) {
        if (process.env.NODE_ENV !== "production") {
          console.info("[TIKÉT] Local administrator password reset URL:", url);
          return;
        }
        throw new Error("Email delivery is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD.");
      }
      const transporter = nodemailer.createTransport({ service: "gmail", auth: { user: gmailUser, pass: gmailAppPassword.replace(/\\s+/g, "") }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 });
      await transporter.sendMail({
        from: { name: "TIKÉT", address: gmailUser },
        to: user.email,
        subject: "Set your TIKÉT administrator password",
        html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#24312b"><h1>Set your administrator password</h1><p>Use the secure link below to choose a password for your TIKÉT administrator account.</p><p><a href="${url.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}" style="display:inline-block;background:#176b45;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none">Set password</a></p><p>If you did not expect administrator access, contact the TIKÉT platform owner.</p></div>`,
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: false,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      const gmailUser = process.env.GMAIL_USER;
      const gmailAppPassword = process.env.GMAIL_APP_PASSWORD;
      if (!gmailUser || !gmailAppPassword) {
        if (process.env.NODE_ENV !== "production") {
          console.info("[TIKÉT] Local email verification URL:", url);
          return;
        }
        throw new Error("Email verification is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD.");
      }

      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: gmailUser,
          pass: gmailAppPassword.replace(/\s+/g, ""),
        },
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      });

      await transporter.sendMail({
        from: { name: "TIKÉT", address: gmailUser },
        to: user.email,
        subject: "Verify your TIKÉT email address",
        html: `
          <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#24312b">
            <h1>Verify your email address</h1>
            <p>Hello,</p>
            <p>Confirm this email address to finish setting up your TIKÉT account.</p>
            <p><a href="${url.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}" style="display:inline-block;background:#176b45;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none">Verify email</a></p>
            <p>This link expires in 1 hour.</p>
          </div>
        `,
      });
    },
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
      "/send-verification-email": { window: 60, max: 3 },
    },
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" },
  },
});
