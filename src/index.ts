import { closeDatabase } from "./config/database.ts";
import { env } from "./config/env.ts";
import { bootstrapApp } from "./bootstrap.ts";

async function start() {
  const app = await bootstrapApp();

  const server = app.listen(env.PORT, () => {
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
