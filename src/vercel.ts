import type { IncomingMessage, ServerResponse } from "node:http";
import { getApp } from "./bootstrap.ts";

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  const app = await getApp();
  app(request, response);
}
