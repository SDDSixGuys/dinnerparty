import type { NextFunction, Request, Response } from "express";
import type { IdentityProviderRegistry } from "../auth/IdentityProvider";
import type { SessionService } from "../auth/SessionService";
import { env } from "../config/env";
import { toPublicUser } from "../models";
import type { AuthService } from "../services/AuthService";

export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessions: SessionService,
    private readonly providers: IdentityProviderRegistry
  ) {}

  /** Public sign-in configuration, so the client bundle needs no build-time secrets/ids. */
  config = (_req: Request, res: Response): void => {
    res.json({
      providers: this.providers.names,
      googleClientId: this.providers.get("google") ? env.GOOGLE_CLIENT_ID : undefined,
    });
  };

  /**
   * Issues a one-time nonce bound to this browser (httpOnly cookie). The client passes it to
   * Google, which embeds it in the ID token; signIn then requires them to match, so a stolen
   * ID token can't be replayed from another browser.
   */
  nonce = (_req: Request, res: Response): void => {
    const nonce = this.sessions.createNonce();
    res.cookie(this.sessions.nonceCookieName, nonce, this.sessions.nonceCookieOptions());
    res.setHeader("Cache-Control", "no-store");
    res.json({ nonce });
  };

  signIn = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { provider, credential } = req.body as { provider: string; credential: string };
      const cookieNonce = req.cookies?.[this.sessions.nonceCookieName];
      // The dev provider has no nonce support; every real OIDC provider must use one.
      const nonce =
        provider === "dev" ? undefined : typeof cookieNonce === "string" ? cookieNonce : "";

      const { user, token } = await this.authService.signIn(provider, credential, nonce);

      res.clearCookie(this.sessions.nonceCookieName, this.sessions.nonceCookieOptions());
      res.cookie(this.sessions.cookieName, token, this.sessions.cookieOptions());
      res.json({ user: toPublicUser(user) });
    } catch (err) {
      next(err);
    }
  };

  logout = (_req: Request, res: Response): void => {
    res.clearCookie(this.sessions.cookieName, this.sessions.cookieOptions(0));
    res.json({ message: "Signed out" });
  };
}
