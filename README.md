# dinnerparty

A recipe manager for people who actually cook. Keep your recipes in nested folders, import
them from any recipe site with one link, and cook from your phone or tablet with step-by-step
mode, servings scaling, built-in timers and a screen that stays awake.

Live at **[dinnerparty.us](https://dinnerparty.us)**.

## Features

- **Import from a URL** — reads the structured recipe data most sites publish; falls back to an
  LLM (Claude Haiku on Amazon Bedrock) for pages without it. For sites that block automated
  imports, paste the recipe text instead
- **Cooking mode** — large text, current-step focus, checkable ingredients and steps, timers,
  screen wake lock, ingredients beside steps on tablets in landscape
- **Organization** — nested folders, favorites, search, filters by difficulty, cuisine, course
  and time
- **Photos** — compressed in the browser (WebP) before upload, with thumbnails for fast lists
- **Themes** — 28 color themes and text sizes, saved to your account across devices
- **Installable** — add it to your home screen as an app
- **Sign in with Google** — no passwords stored

## Tech stack

| Layer    | Technology                                                                 |
| -------- | -------------------------------------------------------------------------- |
| Frontend | React 19, Vite, Tailwind CSS v4, TypeScript, TanStack Query                |
| Backend  | Express 5, TypeScript, layered Controller → Service → Repository design    |
| Data     | DynamoDB (single table), S3 for images                                     |
| Auth     | Google OpenID Connect, server-issued `__Host-` session cookie              |
| AI       | Amazon Bedrock (Claude Haiku 4.5), only when a page has no recipe metadata |
| Hosting  | One Docker image on AWS Lambda (arm64) behind CloudFront                   |

The repo is an npm workspace with two packages: `client/` and `server/`.

## Architecture

```
Browser ──HTTPS──► CloudFront ─┬─ /api/*     ─► Lambda Function URL (IAM/OAC) ─► Express (container)
   │                           ├─ /images/*  ─► S3 (OAC, immutable caching)        │
   │                           └─ /*         ─► Lambda (SPA, cached at the edge)   ├─► DynamoDB
   └──presigned POST (photos)──────────────────► S3 uploads/ (expires in 1 day)    ├─► S3
                                                                                   └─► Bedrock
```

- **One image.** Express serves both the API and the built client. The server is bundled with
  esbuild onto a distroless Node 24 base. On Lambda, the
  [Lambda Web Adapter](https://github.com/awslabs/aws-lambda-web-adapter) turns invocations into
  HTTP requests; anywhere else the container is a normal web server.
- **Photos skip the server.** Browsers upload directly to S3 using short-lived presigned POSTs;
  the API verifies ownership, size and file type before attaching a photo to a recipe.
- **Built-in cost guards.** Token-bucket rate limiting on client and server, daily quotas stored
  in DynamoDB (imports, AI calls, uploads, sign-ups, sign-ins), an AWS Budget, and a kill switch
  that stops the function on traffic floods or when the budget is exceeded.

## Running locally

**Prerequisites:** Node 24+, Docker.

```bash
npm install
cp server/.env.example server/.env   # set SESSION_SECRET: openssl rand -base64 48
npm run local:up                     # starts DynamoDB Local + SeaweedFS (S3) and creates the table/bucket
npm run dev                          # API on :8080, Vite on :5173
```

Open http://localhost:5173. With `ENABLE_DEV_LOGIN=true` you can sign in with any email address;
this login only works locally and is refused in production. To use real Google sign-in, set
`GOOGLE_CLIENT_ID` (see [Google sign-in](#google-sign-in)).

URL import uses a mock AI locally (`AI_PROVIDER=mock`); pages with structured recipe data import
normally. To call Bedrock for real, set `AI_PROVIDER=bedrock`, remove the `local` AWS keys from
`server/.env`, and run with an AWS profile that can invoke the model.

### Tests and checks

```bash
npm test            # server (unit + integration) and client tests
npm run lint
npm run typecheck
```

Integration tests run against the local emulators and are skipped if they aren't running.

### Running the production image

```bash
npm run local:app   # builds the linux/arm64 image and serves it on http://localhost:8080
```

This is the same image that runs on Lambda. Behavior that differs from AWS:

| Local (`docker compose`)             | AWS                                                            |
| ------------------------------------ | -------------------------------------------------------------- |
| Plain HTTP, `NODE_ENV=development`   | HTTPS via CloudFront, `NODE_ENV=production`                    |
| Container runs `node` directly       | Lambda Web Adapter proxies invocations; read-only filesystem   |
| DynamoDB Local (on-demand)           | Provisioned DynamoDB (throttles above the configured capacity) |
| SeaweedFS with public-read `images/` | Private bucket, served only through CloudFront                 |
| Images served from `:8333`           | Images served from the same origin at `/images/*`              |
| Client IP from the socket            | Client IP from `CloudFront-Viewer-Address`                     |
| Rate limits held in one process      | Per Lambda instance (daily quotas in DynamoDB are shared)      |
| Session secret from `.env`           | Session secret from SSM Parameter Store                        |

Always build for `linux/arm64` (the npm scripts do). Native build tools are installed inside the
Linux build stage, so the result is the same on any host.

## Deploying your own copy

### One-time setup

1. **AWS account** on the Paid plan (CloudFront's flat-rate plans aren't available to Free plan
   accounts), with the AWS CLI v2 signed in to a profile.
2. **Google OAuth client** — see [Google sign-in](#google-sign-in).
3. **Bedrock access** — in the Bedrock console for your region, open Claude Haiku 4.5 and
   submit Anthropic's one-time use-case form if prompted.
4. **Local tools** — Docker with buildx, git and openssl.

### Deploy

Deploys require a clean git tree, because the image is tagged with the commit hash.

```bash
AWS_PROFILE=<your-profile> \
GOOGLE_CLIENT_ID=<client-id>.apps.googleusercontent.com \
ALERT_EMAIL=<you@example.com> \
infra/deploy.sh
```

The script creates the ECR repository and the session secret (in SSM) if they don't exist,
builds and pushes the image, and deploys `infra/template.yaml` into your profile's region.
The first deploy runs twice so the app learns its CloudFront URL.

### After the first deploy

1. Confirm the subscription email AWS sends to `ALERT_EMAIL` (budget and kill-switch alerts).
2. Add the printed site URL to your Google OAuth client's authorized JavaScript origins.
3. Subscribe the distribution to CloudFront's flat-rate **Free** plan (CloudFront console →
   your distribution → Pricing plan). It has no overage charges and adds WAF and DDoS
   protection. The template is already compatible, and later deploys keep the plan's firewall
   attached.
4. Sign in, create a recipe with a photo, and import a recipe URL to confirm everything works.

### Custom domain

Request a certificate for your domain in ACM in `us-east-1` (required by CloudFront), validate
it, then deploy with `DOMAIN_NAME=<your-domain>` and `ACM_CERT_ARN=<certificate-arn>`. Point your
DNS at the CloudFront distribution and add the domain to your Google OAuth origins.

### Configuration

Limits and capacity are CloudFormation parameters; override them with
`EXTRA_PARAMS="Key=Value Key2=Value2"` when deploying:

| Parameter                     | Default | Purpose                                             |
| ----------------------------- | ------- | --------------------------------------------------- |
| `MonthlyBudgetUsd`            | 15      | Budget alerts; exceeding it engages the kill switch |
| `AiDailyLimitGlobal`          | 40      | AI-assisted imports per day, site-wide              |
| `ImportDailyLimitPerUser`     | 15      | URL imports per user per day                        |
| `UploadDailyLimitGlobal`      | 300     | Photo uploads per day, site-wide                    |
| `SignupDailyLimitGlobal`      | 20      | New accounts per day, site-wide                     |
| `SigninDailyLimitPerUser`     | 30      | Sign-ins per account per day                        |
| `HourlyInvocationLimit`       | 20000   | Kill switch: requests per hour                      |
| `FiveMinuteInvocationLimit`   | 5000    | Kill switch: requests per 5 minutes                 |
| `HourlyComputeLimitMs`        | 1800000 | Kill switch: compute time per hour                  |
| `ReservedConcurrency`         | 0       | Cap on simultaneous instances (0 = none)            |
| `TableReadCapacity` / `Write` | 20      | Provisioned DynamoDB capacity (25 each is free)     |

If the kill switch fires, the site returns errors until you re-enable it:

```bash
aws lambda delete-function-concurrency --function-name <stack-name>-app
```

### Cost

At hobby scale the app runs almost entirely inside AWS's always-free allowances: roughly
$0–3 a month plus about 1–2¢ per AI-assisted import. The guards above cap what abuse can cost;
with the default budget, spending stops at roughly $15–20 a month in the worst case.

## Google sign-in

1. In the [Google Cloud Console](https://console.cloud.google.com), create a project and
   configure the OAuth consent screen (External, scopes `openid email profile`), then publish it.
2. Create an OAuth client ID of type **Web application**.
3. Add your origins as authorized JavaScript origins: `http://localhost:5173` for local
   development, plus your deployed URL.
4. Set `GOOGLE_CLIENT_ID` locally and pass it to `deploy.sh`. No client secret is needed.

## Contributing

- Code style is enforced by ESLint and Prettier; see [CODING_STANDARDS.md](CODING_STANDARDS.md).
- A pre-commit hook formats staged files and blocks commits containing `.env` files or anything
  that looks like a credential.
- Run `npm test`, `npm run lint` and `npm run typecheck` before opening a pull request.

## Project structure

```
dinnerparty/
├── Dockerfile               # production image (client + server)
├── docker-compose.yml       # local emulators (+ optional production-image run)
├── infra/
│   ├── template.yaml        # CloudFormation: Lambda, CloudFront, DynamoDB, S3, budget, kill switch
│   └── deploy.sh
├── client/src/
│   ├── api/                 # typed API clients (all calls go through HttpClient)
│   ├── auth/                # AuthProvider / useAuth
│   ├── components/  pages/  hooks/  lib/  utils/
│   └── ThemeContext.tsx     # theme presets, synced to account preferences
└── server/src/
    ├── auth/                # sign-in providers (Google OIDC, local dev) and sessions
    ├── config/              # validated environment, AWS clients, secrets
    ├── controllers/  services/  repositories/  models/  schemas/  middleware/
    ├── lib/rateLimit/       # token bucket rate limiter
    ├── services/import/     # recipe URL import pipeline
    ├── container.ts         # dependency wiring
    └── app.ts               # Express app (security headers, CSP, static client)
```
