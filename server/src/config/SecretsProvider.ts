import { GetParametersCommand, SSMClient } from "@aws-sdk/client-ssm";
import { env } from "./env";

export interface AppSecrets {
  sessionSecret: string;
}

/**
 * Resolves runtime secrets. In AWS they live in SSM Parameter Store (SecureString, free tier)
 * so they never appear in the Lambda configuration or the CloudFormation template.
 * Locally they come straight from the environment.
 */
export class SecretsProvider {
  private cached?: Promise<AppSecrets>;

  constructor(private readonly ssm: SSMClient = new SSMClient({ region: env.AWS_REGION })) {}

  get(): Promise<AppSecrets> {
    this.cached ??= this.load().catch((err) => {
      this.cached = undefined;
      throw err;
    });
    return this.cached;
  }

  private async load(): Promise<AppSecrets> {
    const names = [env.SESSION_SECRET_SSM_PARAM].filter((n): n is string => Boolean(n));
    const fromSsm = new Map<string, string>();

    if (names.length > 0) {
      const res = await this.ssm.send(
        new GetParametersCommand({ Names: names, WithDecryption: true })
      );
      if (res.InvalidParameters?.length) {
        throw new Error(`Missing SSM parameters: ${res.InvalidParameters.join(", ")}`);
      }
      for (const p of res.Parameters ?? []) {
        if (p.Name && p.Value) fromSsm.set(p.Name, p.Value);
      }
    }

    const sessionSecret =
      (env.SESSION_SECRET_SSM_PARAM && fromSsm.get(env.SESSION_SECRET_SSM_PARAM)) ||
      env.SESSION_SECRET ||
      (env.NODE_ENV === "production"
        ? ""
        : "dev-only-insecure-session-secret-change-me-0123456789");

    if (sessionSecret.length < 32) {
      throw new Error("Session secret must be at least 32 characters");
    }

    return { sessionSecret };
  }
}

export const secretsProvider = new SecretsProvider();
