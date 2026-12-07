import { createApp } from "./app";
import { env } from "./config/env";
import { secretsProvider } from "./config/SecretsProvider";

async function start() {
  // Fail fast at boot (rather than on the first request) if secrets are misconfigured.
  await secretsProvider.get();

  const server = createApp().listen(env.PORT, () => {
    console.log(`Server listening on port ${env.PORT}`);
  });

  const shutdown = () => server.close(() => process.exit(0));
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

start().catch((err) => {
  console.error("Failed to start server", err);
  process.exit(1);
});
