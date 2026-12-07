/** Normalised identity asserted by an external sign-in provider. */
export interface VerifiedIdentity {
  provider: string;
  subject: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
}

export interface VerifyOptions {
  /** Expected nonce bound to the browser session that started sign-in (replay protection). */
  nonce?: string;
}

/**
 * Strategy interface for sign-in providers. Adding a provider (Microsoft, Apple, ...) means
 * implementing this and registering it in IdentityProviderRegistry — nothing else changes.
 */
export interface IdentityProvider {
  readonly name: string;
  verify(credential: string, options?: VerifyOptions): Promise<VerifiedIdentity>;
}

export class IdentityProviderRegistry {
  private readonly providers = new Map<string, IdentityProvider>();

  register(provider: IdentityProvider): this {
    this.providers.set(provider.name, provider);
    return this;
  }

  get(name: string): IdentityProvider | undefined {
    return this.providers.get(name);
  }

  get names(): string[] {
    return [...this.providers.keys()];
  }
}
