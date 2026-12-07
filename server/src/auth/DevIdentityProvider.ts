import { z } from "zod";
import { AuthError } from "../errors/AppError";
import type { IdentityProvider, VerifiedIdentity } from "./IdentityProvider";

/**
 * Local-development-only provider: the "credential" is just an email address. Lets the app
 * be exercised end-to-end (including in docker-compose) without Google credentials.
 * Registration is refused when NODE_ENV=production (see config/env.ts and auth/index.ts).
 */
export class DevIdentityProvider implements IdentityProvider {
  readonly name = "dev";

  async verify(credential: string): Promise<VerifiedIdentity> {
    const email = z.email().safeParse(credential.trim().toLowerCase());
    if (!email.success) throw new AuthError("Dev login requires an email address");
    return {
      provider: this.name,
      subject: email.data,
      email: email.data,
      emailVerified: true,
      name: email.data.split("@")[0],
    };
  }
}
