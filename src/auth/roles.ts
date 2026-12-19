import type { Request, RequestHandler } from "express";
import { fromNodeHeaders } from "better-auth/node";
import type { AuthInstance } from "./auth.ts";

export type UserRole = "buyer" | "operator" | "admin";
export type AuthenticatedUser = { id: string; role: UserRole; email: string; name: string };
export type AuthRequest = Request & { user?: AuthenticatedUser };

function isRole(value: unknown): value is UserRole {
  return value === "buyer" || value === "operator" || value === "admin";
}

export const optionalAuth: (auth: AuthInstance) => RequestHandler = (auth) =>
  async (request, _response, next) => {
    try {
      const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
      if (session) {
        const role = isRole(session.user.role) ? session.user.role : "buyer";
        (request as AuthRequest).user = {
          id: session.user.id,
          role,
          email: session.user.email,
          name: session.user.name,
        };
      }
      next();
    } catch (error) {
      next(error);
    }
  };

export function requireRoles(auth: AuthInstance, ...roles: UserRole[]): RequestHandler {
  return async (request, response, next) => {
    try {
      const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
      if (!session) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const role = isRole(session.user.role) ? session.user.role : "buyer";
      if (!roles.includes(role)) {
        response.status(403).json({ message: "You do not have permission to perform this action." });
        return;
      }

      (request as AuthRequest).user = {
        id: session.user.id,
        role,
        email: session.user.email,
        name: session.user.name,
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}
