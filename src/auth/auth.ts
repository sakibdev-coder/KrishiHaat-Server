import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { jwt } from "better-auth/plugins";
import { dash } from "@better-auth/infra";
import type { Db } from "mongodb";
import { env } from "../config/env.ts";

export function createAuth(database: Db) {
  return betterAuth({
    database: mongodbAdapter(database),
    baseURL: env.API_BASE_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.WEB_ORIGIN],
    ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          socialProviders: {
            google: {
              clientId: env.GOOGLE_CLIENT_ID,
              clientSecret: env.GOOGLE_CLIENT_SECRET,
            },
          },
        }
      : {}),
    emailAndPassword: { enabled: true, minPasswordLength: 6 },
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: true,
          defaultValue: "user",
          input: true,
        },
        farmName: { type: "string", required: false },
        phone: { type: "string", required: false },
        district: { type: "string", required: false },
        address: { type: "string", required: false },
        isVerified: {
          type: "boolean",
          required: true,
          defaultValue: false,
          input: false,
        },
        operatorApplicationId: { type: "string", required: false, input: false },
        operatorApplicationStatus: { type: "string", required: false, input: false },
        cooperativeName: { type: "string", required: false, input: false },
        operatorApplicationNote: { type: "string", required: false, input: false },
        operatorApplicationSubmittedAt: { type: "string", required: false, input: false },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const role = user.role === "operator" ? "operator" : "user";
            const { farmName, ...userFields } = user;
            return {
              data: {
                ...userFields,
                ...(role === "operator" && farmName ? { farmName } : {}),
                role,
                isVerified: false,
              },
            };
          },
        },
      },
    },
    plugins: [
      jwt({
        jwt: {
          definePayload: ({ user }) => ({ email: user.email }),
        },
      }),
      ...(env.BETTER_AUTH_API_KEY ? [dash({ apiKey: env.BETTER_AUTH_API_KEY })] : []),
    ],
  });
}

export type AuthInstance = ReturnType<typeof createAuth>;

export async function provisionAdmin(auth: AuthInstance, database: Db) {
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) return;

  const users = database.collection("user");
  let user = await users.findOne({ email: env.ADMIN_EMAIL.toLowerCase() });
  if (!user) {
    await auth.api.signUpEmail({
      body: {
        email: env.ADMIN_EMAIL.toLowerCase(),
        password: env.ADMIN_PASSWORD,
        name: env.ADMIN_NAME,
      },
    });
    user = await users.findOne({ email: env.ADMIN_EMAIL.toLowerCase() });
  }
  if (!user) throw new Error("Admin account bootstrap did not create a user.");
  await users.updateOne({ _id: user._id }, { $set: { role: "admin" } });
}
