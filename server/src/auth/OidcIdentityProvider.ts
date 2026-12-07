import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { AuthError } from "../errors/AppError";
import type { IdentityProvider, VerifiedIdentity, VerifyOptions } from "./IdentityProvider";

export interface OidcProviderConfig {
  name: string;
  issuers: string[];
  jwksUri: string;
  /** OAuth client id(s) the ID token must be issued for. */
  audience: string;
}

/**
 * Verifies OpenID Connect ID tokens locally against the provider's published JWKS (keys are
 * fetched once and cached by jose), checking signature, issuer, audience, expiry and nonce.
 * No per-login call to the provider is needed.
 */
export class OidcIdentityProvider implements IdentityProvider {
  readonly name: string;
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;

  constructor(private readonly config: OidcProviderConfig) {
    this.name = config.name;
    this.jwks = createRemoteJWKSet(new URL(config.jwksUri), {
      timeoutDuration: 5000,
      cooldownDuration: 30_000,
    });
  }

  async verify(credential: string, options: VerifyOptions = {}): Promise<VerifiedIdentity> {
    let payload: JWTPayload & Record<string, unknown>;
    try {
      ({ payload } = await jwtVerify(credential, this.jwks, {
        issuer: this.config.issuers,
        audience: this.config.audience,
        algorithms: ["RS256"],
        clockTolerance: 30,
      }));
    } catch {
      throw new AuthError("Sign-in could not be verified");
    }

    if (options.nonce !== undefined && payload.nonce !== options.nonce) {
      throw new AuthError("Sign-in could not be verified");
    }
    if (typeof payload.sub !== "string" || typeof payload.email !== "string") {
      throw new AuthError("Sign-in provider did not supply an email address");
    }

    return {
      provider: this.name,
      subject: payload.sub,
      email: payload.email.toLowerCase(),
      emailVerified: payload.email_verified === true,
      name: typeof payload.name === "string" ? payload.name : undefined,
      picture: typeof payload.picture === "string" ? payload.picture : undefined,
    };
  }
}

export function createGoogleProvider(clientId: string): OidcIdentityProvider {
  return new OidcIdentityProvider({
    name: "google",
    issuers: ["https://accounts.google.com", "accounts.google.com"],
    jwksUri: "https://www.googleapis.com/oauth2/v3/certs",
    audience: clientId,
  });
}
