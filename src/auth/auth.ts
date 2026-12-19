import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { jwt } from "better-auth/plugins";
import type { Db } from "mongodb";
import { env } from "../config/env.ts";

export function createAuth(database: Db) {
  return betterAuth({
    database: mongodbAdapter(database),
    baseURL: env.API_BASE_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.WEB_ORIGIN],
    emailAndPassword: { enabled: true },
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: true,
          defaultValue: "buyer",
          input: false,
        },
      },
    },
    plugins: [jwt()],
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
