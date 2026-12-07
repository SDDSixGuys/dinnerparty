import { randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import type { CookieOptions } from "express";
import { isProduction } from "../config/env";
import type { SecretsProvider } from "../config/SecretsProvider";

export interface SessionClaims {
  userId: string;
  sessionVersion: number;
  issuedAt: number;
}

const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
/** Sessions older than this are transparently re-issued (sliding expiry). */
const REFRESH_AFTER_SECONDS = 24 * 60 * 60;
const NONCE_TTL_SECONDS = 10 * 60;

/**
 * Issues and verifies our own session tokens (HS256 JWT in an httpOnly cookie). The
 * external provider is only trusted once, at sign-in.
 */
export class SessionService {
  /** `__Host-` prefix forces Secure + Path=/ + no Domain, so subdomains can't plant it. */
  readonly cookieName = isProduction ? "__Host-session" : "session";
  readonly nonceCookieName = isProduction ? "__Host-signin-nonce" : "signin-nonce";

  constructor(private readonly secrets: SecretsProvider) {}

  async issue(userId: string, sessionVersion: number): Promise<string> {
    return new SignJWT({ sv: sessionVersion })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
      .setAudience("dinnerparty:session")
      .sign(await this.key());
  }

  async verify(token: string): Promise<SessionClaims | null> {
    try {
      const { payload } = await jwtVerify(token, await this.key(), {
        algorithms: ["HS256"],
        audience: "dinnerparty:session",
      });
      if (typeof payload.sub !== "string" || typeof payload.sv !== "number") return null;
      return { userId: payload.sub, sessionVersion: payload.sv, issuedAt: payload.iat ?? 0 };
    } catch {
      return null;
    }
  }

  shouldRefresh(claims: SessionClaims, nowSec = Math.floor(Date.now() / 1000)): boolean {
    return nowSec - claims.issuedAt > REFRESH_AFTER_SECONDS;
  }

  cookieOptions(maxAgeSeconds = SESSION_TTL_SECONDS): CookieOptions {
    return {
      httpOnly: true,
      secure: isProduction,
      sameSite: "lax",
      path: "/",
      maxAge: maxAgeSeconds * 1000,
    };
  }

  nonceCookieOptions(): CookieOptions {
    return { ...this.cookieOptions(NONCE_TTL_SECONDS), sameSite: "strict" };
  }

  createNonce(): string {
    return randomBytes(24).toString("base64url");
  }

  private async key(): Promise<Uint8Array> {
    const { sessionSecret } = await this.secrets.get();
    return new TextEncoder().encode(sessionSecret);
  }
}
