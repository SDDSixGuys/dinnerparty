import { randomUUID } from "node:crypto";
import type { IdentityProviderRegistry, VerifiedIdentity } from "../auth/IdentityProvider";
import type { SessionService } from "../auth/SessionService";
import {
  AuthError,
  ConflictError,
  TooManyRequestsError,
  ValidationError,
} from "../errors/AppError";
import { DEFAULT_PREFERENCES, type Folder, type User } from "../models";
import { isConditionalCheckFailed } from "../repositories/DynamoTable";
import type { QuotaRepository } from "../repositories/QuotaRepository";
import type { UserRepository } from "../repositories/UserRepository";

export interface AuthLimits {
  /** New accounts per day across the whole site. Sign-up is free via Google, so without a
   *  global cap one person could mint unlimited accounts and multiply every per-user quota. */
  signupsPerDay: number;
  /** Successful sign-ins per account per day. Deliberately per account rather than global:
   *  a global sign-in cap would let an attacker lock every real user out. */
  signInsPerUserPerDay: number;
}

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly providers: IdentityProviderRegistry,
    private readonly sessions: SessionService,
    private readonly quotas: Pick<QuotaRepository, "tryConsume" | "refund">,
    private readonly limits: AuthLimits
  ) {}

  /**
   * Verifies a provider credential and returns the local user, creating it on first sign-in.
   * An existing account is linked to a new provider only when that provider asserts the
   * email is verified — otherwise anyone could claim an account by typing its email.
   */
  async signIn(
    providerName: string,
    credential: string,
    nonce: string | undefined
  ): Promise<{ user: User; token: string }> {
    const provider = this.providers.get(providerName);
    if (!provider) throw new ValidationError("Unsupported sign-in method");

    const identity = await provider.verify(credential, { nonce });
    const user = await this.resolveUser(identity);
    const token = await this.sessions.issue(user.id, user.sessionVersion ?? 0);
    return { user, token };
  }

  private async resolveUser(identity: VerifiedIdentity, attempt = 0): Promise<User> {
    const existingId = await this.users.findIdByIdentity(identity.provider, identity.subject);
    if (existingId) {
      const user = await this.users.findById(existingId);
      if (!user) throw new AuthError("Account not found");
      await this.consumeSignIn(user.id);
      return user;
    }

    const emailOwnerId = await this.users.findIdByEmail(identity.email);
    if (emailOwnerId) {
      if (!identity.emailVerified) {
        throw new ConflictError("An account with this email already exists");
      }
      try {
        await this.users.linkIdentity({
          provider: identity.provider,
          subject: identity.subject,
          userId: emailOwnerId,
          createdAt: new Date().toISOString(),
        });
      } catch (err) {
        if (!isConditionalCheckFailed(err) || attempt > 0) throw err;
        return this.resolveUser(identity, attempt + 1);
      }
      const user = await this.users.findById(emailOwnerId);
      if (!user) throw new AuthError("Account not found");
      await this.consumeSignIn(user.id);
      return user;
    }

    if (!identity.emailVerified) {
      throw new AuthError("Please verify your email address with your sign-in provider first");
    }

    // Counted only after the provider vouched for the identity, so junk credentials can't
    // burn the day's sign-ups (those are throttled by the per-IP sign-in rate limit).
    if (!(await this.quotas.tryConsume(SIGNUP_SCOPE, this.limits.signupsPerDay))) {
      throw new TooManyRequestsError(
        "We're not accepting new sign-ups for the rest of today. Please try again tomorrow."
      );
    }

    const now = new Date().toISOString();
    const userId = randomUUID();
    const rootFolder: Folder = {
      id: randomUUID(),
      userId,
      name: "My Recipes",
      parentId: null,
      path: "",
      depth: 0,
      sortOrder: 0,
      color: "",
      icon: "",
      createdAt: now,
      updatedAt: now,
    };
    rootFolder.path = `/${rootFolder.id}`;

    const user: User = {
      id: userId,
      email: identity.email,
      emailVerified: identity.emailVerified,
      displayName: (identity.name || identity.email.split("@")[0]).slice(0, 50),
      avatarUrl: identity.picture?.startsWith("https://") ? identity.picture : "",
      rootFolderId: rootFolder.id,
      preferences: { ...DEFAULT_PREFERENCES },
      identities: [{ provider: identity.provider, subject: identity.subject }],
      sessionVersion: 0,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await this.users.createWithIdentity(user, rootFolder, {
        provider: identity.provider,
        subject: identity.subject,
        userId,
        createdAt: now,
      });
      return user;
    } catch (err) {
      // No account was created, so the sign-up slot goes back.
      await this.quotas.refund(SIGNUP_SCOPE).catch(() => undefined);
      // Lost a race with a concurrent first sign-in for the same identity: re-resolve once.
      if (isConditionalCheckFailed(err) && attempt === 0) {
        return this.resolveUser(identity, attempt + 1);
      }
      throw err;
    }
  }

  private async consumeSignIn(userId: string): Promise<void> {
    if (
      !(await this.quotas.tryConsume(`signin#user#${userId}`, this.limits.signInsPerUserPerDay))
    ) {
      throw new TooManyRequestsError(
        "Too many sign-ins for this account today. Please try again tomorrow."
      );
    }
  }
}

const SIGNUP_SCOPE = "signup#global";
