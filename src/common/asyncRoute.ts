import type { Request, RequestHandler, Response } from "express";

export type AsyncController = (
  request: Request,
  response: Response,
) => Promise<unknown>;

export const asyncRoute = (controller: AsyncController): RequestHandler =>
  (request, response, next) => {
    void controller(request, response).catch(next);
  };
