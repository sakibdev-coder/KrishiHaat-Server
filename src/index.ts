import { createApp } from "./app.ts";
import { createAuth, provisionAdmin } from "./auth/auth.ts";
import { closeDatabase, connectDatabase } from "./config/database.ts";
import { env } from "./config/env.ts";
import { sampleCrops, sampleProducts } from "./data/seed.ts";
import { Batch } from "./features/batch/batch.model.ts";
import { Crop } from "./features/crop/crop.model.ts";

async function start() {
  const database = await connectDatabase();
  const auth = createAuth(database);
  await provisionAdmin(auth, database);
  if ((await Batch.estimatedDocumentCount()) === 0) {
    await Batch.insertMany(sampleProducts);
    console.info("Added sample harvest batches.");
  }
  if ((await Crop.estimatedDocumentCount()) === 0) {
    await Crop.insertMany(sampleCrops);
    console.info("Added sample crops.");
  }

  const server = createApp(auth).listen(env.PORT, () => {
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
