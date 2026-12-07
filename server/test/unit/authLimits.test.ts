import { describe, expect, it } from "vitest";
import { IdentityProviderRegistry, type IdentityProvider } from "../../src/auth/IdentityProvider";
import type { SessionService } from "../../src/auth/SessionService";
import { TooManyRequestsError } from "../../src/errors/AppError";
import type { Folder, Identity, User } from "../../src/models";
import type { UserRepository } from "../../src/repositories/UserRepository";
import { AuthService } from "../../src/services/AuthService";

/** In-memory stand-ins for the DynamoDB-backed collaborators. */
function setup(limits = { signupsPerDay: 2, signInsPerUserPerDay: 3 }) {
  const users = new Map<string, User>();
  const identities = new Map<string, string>();
  const counters = new Map<string, number>();

  const repo = {
    findById: async (id: string) => users.get(id) ?? null,
    findIdByIdentity: async (p: string, s: string) => identities.get(`${p}#${s}`) ?? null,
    findIdByEmail: async () => null,
    createWithIdentity: async (user: User, _root: Folder, identity: Identity) => {
      users.set(user.id, user);
      identities.set(`${identity.provider}#${identity.subject}`, user.id);
    },
  } as unknown as UserRepository;

  const quotas = {
    tryConsume: async (scope: string, limit: number) => {
      const used = counters.get(scope) ?? 0;
      if (used >= limit) return false;
      counters.set(scope, used + 1);
      return true;
    },
    refund: async (scope: string) => {
      counters.set(scope, Math.max(0, (counters.get(scope) ?? 0) - 1));
    },
  };

  // The "credential" is simply the email in these tests.
  const provider: IdentityProvider = {
    name: "test",
    verify: async (credential) => ({
      provider: "test",
      subject: credential,
      email: credential,
      emailVerified: true,
    }),
  };
  const sessions = { issue: async () => "token" } as unknown as SessionService;
  const service = new AuthService(
    repo,
    new IdentityProviderRegistry().register(provider),
    sessions,
    quotas,
    limits
  );
  const signIn = (email: string) => service.signIn("test", email, undefined);
  return { signIn, counters, users };
}

describe("AuthService abuse caps", () => {
  it("stops new sign-ups after the global daily limit, without affecting existing users", async () => {
    const { signIn } = setup();
    await signIn("a@example.com");
    await signIn("b@example.com");
    await expect(signIn("c@example.com")).rejects.toBeInstanceOf(TooManyRequestsError);
    await expect(signIn("a@example.com")).resolves.toMatchObject({ token: "token" });
  });

  it("caps sign-ins per account per day, independently for each account", async () => {
    const { signIn } = setup({ signupsPerDay: 10, signInsPerUserPerDay: 2 });
    await signIn("a@example.com"); // sign-up (not counted as a sign-in)
    await signIn("a@example.com");
    await signIn("a@example.com");
    await expect(signIn("a@example.com")).rejects.toBeInstanceOf(TooManyRequestsError);
    await signIn("b@example.com");
    await expect(signIn("b@example.com")).resolves.toBeTruthy();
  });

  it("refunds the sign-up slot when account creation fails", async () => {
    const { signIn, counters } = setupWithFailingCreate();
    await expect(signIn("x@example.com")).rejects.toThrow("boom");
    expect(counters.get("signup#global") ?? 0).toBe(0);
  });
});

function setupWithFailingCreate() {
  const counters = new Map<string, number>();
  const repo = {
    findIdByIdentity: async () => null,
    findIdByEmail: async () => null,
    createWithIdentity: async () => {
      throw new Error("boom");
    },
  } as unknown as UserRepository;
  const quotas = {
    tryConsume: async (scope: string) => {
      counters.set(scope, (counters.get(scope) ?? 0) + 1);
      return true;
    },
    refund: async (scope: string) => {
      counters.set(scope, (counters.get(scope) ?? 0) - 1);
    },
  };
  const provider: IdentityProvider = {
    name: "test",
    verify: async (c) => ({ provider: "test", subject: c, email: c, emailVerified: true }),
  };
  const service = new AuthService(
    repo,
    new IdentityProviderRegistry().register(provider),
    { issue: async () => "t" } as unknown as SessionService,
    quotas,
    { signupsPerDay: 5, signInsPerUserPerDay: 5 }
  );
  return { signIn: (e: string) => service.signIn("test", e, undefined), counters };
}
