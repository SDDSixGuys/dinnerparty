import type { NextFunction, Request, Response } from "express";
import { sessionService } from "../auth";
import type { User } from "../models";
import { UserRepository } from "../repositories/UserRepository";

export interface AuthContext {
  userId: string;
  rootFolderId: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthContext;
    }
  }
}

const users = new UserRepository();

/**
 * Short-lived per-process cache of session-relevant user state so most requests don't need
 * a DynamoDB read. Revocation ("sign out everywhere", account deletion) therefore takes
 * effect within CACHE_TTL_MS on warm instances.
 */
const CACHE_TTL_MS = 30_000;
const cache = new Map<string, { user: User; expires: number }>();

async function loadUser(userId: string): Promise<User | null> {
  const hit = cache.get(userId);
  if (hit && hit.expires > Date.now()) return hit.user;
  const user = await users.findById(userId);
  if (cache.size > 5000) cache.clear();
  if (user) cache.set(userId, { user, expires: Date.now() + CACHE_TTL_MS });
  else cache.delete(userId);
  return user;
}

export function invalidateUserCache(userId: string): void {
  cache.delete(userId);
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[sessionService.cookieName];
    const claims = typeof token === "string" ? await sessionService.verify(token) : null;
    const user = claims ? await loadUser(claims.userId) : null;

    if (!claims || !user || (user.sessionVersion ?? 0) !== claims.sessionVersion) {
      res.clearCookie(sessionService.cookieName, sessionService.cookieOptions(0));
      res.status(401).json({ error: "Not authenticated" });
      return;
    }

    // Sliding expiry: re-issue long-lived sessions so active users stay signed in.
    if (sessionService.shouldRefresh(claims)) {
      const fresh = await sessionService.issue(user.id, user.sessionVersion ?? 0);
      res.cookie(sessionService.cookieName, fresh, sessionService.cookieOptions());
    }

    req.user = { userId: user.id, rootFolderId: user.rootFolderId };
    next();
  } catch (err) {
    next(err);
  }
}
