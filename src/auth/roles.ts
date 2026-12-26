import type { Request, RequestHandler } from "express";
import { fromNodeHeaders } from "better-auth/node";
import type { Db } from "mongodb";
import { HttpError } from "../common/errors.ts";
import type { AuthInstance } from "./auth.ts";

export type UserRole = "user" | "operator" | "admin";
export type AuthenticatedUser = {
  id: string;
  role: UserRole;
  email: string;
  name: string;
  phone?: string;
  district?: string;
  address?: string;
  farmName?: string;
  isVerified: boolean;
};
type TokenPrincipal = { email: string };
export type AuthRequest = Request & { user?: TokenPrincipal | AuthenticatedUser };

function isRole(value: unknown): value is UserRole {
  return value === "user" || value === "operator" || value === "admin";
}

function getRole(value: unknown): UserRole {
  if (value === "operator" || value === "admin") return value;
  return "user";
}

function toAuthenticatedUser(
  user: AuthInstance["$Infer"]["Session"]["user"],
  role: UserRole,
): AuthenticatedUser {
  return {
    id: user.id,
    role,
    email: user.email,
    name: user.name,
    phone: user.phone ?? undefined,
    district: user.district ?? undefined,
    address: user.address ?? undefined,
    farmName: user.farmName ?? undefined,
    isVerified: user.isVerified === true,
  };
}

function fromDatabaseUser(user: Record<string, unknown>, email: string): AuthenticatedUser | undefined {
  const id = typeof user.id === "string"
    ? user.id
    : typeof user._id === "string"
      ? user._id
      : user._id && typeof user._id === "object" && "toString" in user._id
        ? user._id.toString()
        : undefined;
  const name = typeof user.name === "string" ? user.name : undefined;
  if (!id || !name) return undefined;
  return {
    id,
    role: isRole(user.role) ? user.role : getRole(user.role),
    email,
    name,
    phone: typeof user.phone === "string" ? user.phone : undefined,
    district: typeof user.district === "string" ? user.district : undefined,
    address: typeof user.address === "string" ? user.address : undefined,
    farmName: typeof user.farmName === "string" ? user.farmName : undefined,
    isVerified: user.isVerified === true,
  };
}

export function getAuthenticatedUser(request: Request): AuthenticatedUser {
  const user = (request as AuthRequest).user;
  if (!user || !("role" in user)) throw new HttpError(401, "Authentication required.");
  return user;
}

async function loadUserFromBearer(auth: AuthInstance, databaseEmailToken: string) {
  const { payload } = await auth.api.verifyJWT({ body: { token: databaseEmailToken } });
  if (!payload || typeof payload.email !== "string" || !payload.email.trim()) return undefined;
  return payload.email.trim().toLowerCase();
}

export const optionalAuth: (auth: AuthInstance, database?: Db) => RequestHandler = (auth, database) =>
  async (request, _response, next) => {
    try {
      const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
      if (session) {
        const role = getRole(session.user.role);
        (request as AuthRequest).user = toAuthenticatedUser(session.user, role);
        next();
        return;
      }

      const authorization = request.get("authorization");
      const match = authorization && /^Bearer ([^\s]+)$/i.exec(authorization);
      if (match && database) {
        const email = await loadUserFromBearer(auth, match[1]).catch(() => undefined);
        if (email) {
          const record = await database.collection("user").findOne({ email });
          const user = record ? fromDatabaseUser(record, email) : undefined;
          if (user) (request as AuthRequest).user = user;
        }
      }
      next();
    } catch (error) {
      next(error);
    }
  };

export function verifyToken(auth: AuthInstance): RequestHandler {
  return async (request, response, next) => {
    const authorization = request.get("authorization");
    const match = authorization && /^Bearer ([^\s]+)$/i.exec(authorization);
    if (!match) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    try {
      const { payload } = await auth.api.verifyJWT({ body: { token: match[1] } });
      if (!payload || typeof payload.email !== "string" || !payload.email.trim()) {
        response.status(401).json({ message: "Invalid or expired authentication token." });
        return;
      }
      (request as AuthRequest).user = { email: payload.email.trim().toLowerCase() };
      next();
    } catch (error) {
      next(error);
    }
  };
}

function roleGuard(database: Db, allowedRoles: UserRole[], requireVerifiedOperator = false): RequestHandler {
  return async (request, response, next) => {
    const principal = (request as AuthRequest).user;
    if (!principal || !principal.email) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    try {
      const record = await database.collection("user").findOne({
        email: principal.email.toLowerCase(),
      });
      if (!record) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }
      const user = fromDatabaseUser(record, principal.email.toLowerCase());
      if (!user) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }
      (request as AuthRequest).user = user;
      if (!allowedRoles.includes(user.role)) {
        response.status(403).json({ message: "You do not have permission to perform this action." });
        return;
      }
      if (requireVerifiedOperator && !user.isVerified) {
        response.status(403).json({ message: "Your operator account must be verified before managing harvests." });
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function verifyUser(database: Db): RequestHandler {
  return roleGuard(database, ["user"]);
}

export function verifyOperator(database: Db, requireVerified = false): RequestHandler {
  return roleGuard(database, ["operator"], requireVerified);
}

export function verifyAdmin(database: Db): RequestHandler {
  return roleGuard(database, ["admin"]);
}
