import { createApp } from "./app.ts";
import { createAuth, provisionAdmin } from "./auth/auth.ts";
import { closeDatabase, connectDatabase } from "./config/database.ts";
import { env } from "./config/env.ts";
import { seedMarketplaceData } from "./data/seed.ts";

async function start() {
  const database = await connectDatabase();
  const auth = createAuth(database);
  await provisionAdmin(auth, database);
  await seedMarketplaceData(database);

  const server = createApp(auth, database).listen(env.PORT, () => {
    console.info(`KrishiHaat API listening on http://localhost:${env.PORT}`);
  });

  const shutdown = () => {
    server.close(() => {
      void closeDatabase().finally(() => process.exit(0));
    });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

start().catch((error: unknown) => {
  console.error("Could not start the API:", error);
  void closeDatabase().finally(() => process.exit(1));
});
