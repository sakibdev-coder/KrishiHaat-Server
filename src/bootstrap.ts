import { createApp } from "./app.ts";
import { createAuth, provisionAdmin } from "./auth/auth.ts";
import { connectDatabase } from "./config/database.ts";
import { seedDemoAccounts } from "./data/demoAccounts.ts";
import { seedMarketplaceData } from "./data/seed.ts";

let appPromise: Promise<ReturnType<typeof createApp>> | undefined;

export async function bootstrapApp() {
  const database = await connectDatabase();
  const auth = createAuth(database);
  await provisionAdmin(auth, database);
  await seedMarketplaceData(database);
  await seedDemoAccounts(auth, database);
  return createApp(auth, database);
}

export function getApp() {
  appPromise ??= bootstrapApp();
  return appPromise;
}
