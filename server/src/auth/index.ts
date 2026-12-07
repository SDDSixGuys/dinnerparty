import { env, isProduction } from "../config/env";
import { secretsProvider } from "../config/SecretsProvider";
import { DevIdentityProvider } from "./DevIdentityProvider";
import { IdentityProviderRegistry } from "./IdentityProvider";
import { createGoogleProvider } from "./OidcIdentityProvider";
import { SessionService } from "./SessionService";

export const identityProviders = new IdentityProviderRegistry();

if (env.GOOGLE_CLIENT_ID) {
  identityProviders.register(createGoogleProvider(env.GOOGLE_CLIENT_ID));
}
if (env.ENABLE_DEV_LOGIN && !isProduction) {
  identityProviders.register(new DevIdentityProvider());
}

export const sessionService = new SessionService(secretsProvider);
