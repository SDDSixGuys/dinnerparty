#!/usr/bin/env node
// Pre-commit guard: blocks commits that stage environment files or content that looks like a
// credential. Runs on staged content (what will actually be committed), not the working tree.
import { execFileSync } from "node:child_process";

const PATTERNS = [
  ["AWS access key id", /\b(AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["AWS secret access key", /aws_?secret_?access_?key\s*[:=]\s*["']?[A-Za-z0-9/+]{40}/i],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["Google OAuth client secret", /\bGOCSPX-[0-9A-Za-z_-]{20,}/],
  ["Private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["Anthropic API key", /\bsk-ant-[0-9A-Za-z_-]{20,}/],
  ["Amazon Bedrock API key", /\bABSK[A-Za-z0-9+/=]{40,}/],
  ["JSON Web Token", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ["OpenAI-style API key", /\bsk-[A-Za-z0-9]{32,}\b/],
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  ["Slack token", /\bxox[baprs]-[A-Za-z0-9-]{10,}/],
  ["Connection string with password", /\b[a-z+]+:\/\/[^\s:/@]+:[^\s@/]{6,}@/i],
  [
    "Hard-coded secret assignment",
    /\b[A-Z0-9_]*(SECRET|API_KEY|ACCESS_KEY|PASSWORD|TOKEN)\s*=\s*["']?[A-Za-z0-9/+_=-]{16,}/,
  ],
  [
    "Hard-coded secret property",
    /\b\w*(secret|apiKey|api_key|password|accessKey|privateKey)["']?\s*[:=]\s*["'][A-Za-z0-9/+_=-]{20,}["']/i,
  ],
];

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const files = git("diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z")
  .split("\0")
  .filter(Boolean);
const problems = [];

for (const file of files) {
  const base = file.split("/").pop();
  if (/^\.env(\..*)?$/.test(base) && !base.endsWith(".example")) {
    problems.push(`${file}: environment files must never be committed`);
    continue;
  }
  if (
    /\.(pem|key|p12|pfx|jks|keystore)$|^id_(rsa|ecdsa|ed25519)$|^credentials(\.json)?$|^\.npmrc$/i.test(
      base
    )
  ) {
    problems.push(`${file}: key/credential files must never be committed`);
    continue;
  }
  if (
    /\.(png|jpe?g|webp|gif|ico|mp3|wav|woff2?|pdf)$/i.test(file) ||
    file.endsWith("package-lock.json")
  )
    continue;

  const content = git("show", `:${file}`);
  content.split("\n").forEach((line, i) => {
    if (line.includes("check-secrets: allow")) return;
    for (const [label, re] of PATTERNS) {
      if (re.test(line)) problems.push(`${file}:${i + 1}: possible ${label}`);
    }
  });
}

if (problems.length) {
  console.error("\n✖ Commit blocked — possible secrets staged:\n");
  for (const p of problems) console.error(`  ${p}`);
  console.error(
    "\nRemove them (use server/.env or SSM), or append `check-secrets: allow` to a line that is a known false positive.\n"
  );
  process.exit(1);
}
