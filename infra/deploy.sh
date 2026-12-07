#!/usr/bin/env bash
# Builds the arm64 image, pushes it to ECR and deploys infra/template.yaml.
#
# Prereqs: AWS CLI v2 (logged in: `aws sso login` or credentials), Docker, openssl.
# Usage:
#   AWS_PROFILE=dinnerparty GOOGLE_CLIENT_ID=... ALERT_EMAIL=you@example.com infra/deploy.sh
# Optional env: STACK_NAME (dinnerparty), AWS_REGION (defaults to the profile's region),
#               DOMAIN_NAME + ACM_CERT_ARN,
#               MONTHLY_BUDGET_USD (15), EXTRA_PARAMS ("Key=Value Key2=Value2").
set -euo pipefail

STACK_NAME="${STACK_NAME:-dinnerparty}"
# All regional resources go in the profile's region (AWS projects are pinned to one region).
AWS_REGION="${AWS_REGION:-$(aws configure get region 2>/dev/null || true)}"
AWS_REGION="${AWS_REGION:-us-east-1}"
export AWS_REGION AWS_DEFAULT_REGION="$AWS_REGION"
: "${GOOGLE_CLIENT_ID:?Set GOOGLE_CLIENT_ID}"
: "${ALERT_EMAIL:?Set ALERT_EMAIL}"
SECRET_PARAM="/${STACK_NAME}/session-secret"
REPO="${STACK_NAME}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [[ -n "$(git -C "$ROOT" status --porcelain)" ]]; then
  echo "Refusing to deploy with uncommitted changes (the image tag is the git commit)." >&2
  exit 1
fi
TAG="$(git -C "$ROOT" rev-parse --short=12 HEAD)"
ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
REGISTRY="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"
IMAGE_URI="${REGISTRY}/${REPO}:${TAG}"

echo "==> ECR repository"
if ! aws ecr describe-repositories --repository-names "$REPO" >/dev/null 2>&1; then
  aws ecr create-repository --repository-name "$REPO" \
    --image-scanning-configuration scanOnPush=true \
    --image-tag-mutability IMMUTABLE >/dev/null
  # Keep only the last 5 images (ECR storage is billed per GB-month).
  aws ecr put-lifecycle-policy --repository-name "$REPO" --lifecycle-policy-text \
    '{"rules":[{"rulePriority":1,"selection":{"tagStatus":"any","countType":"imageCountMoreThan","countNumber":5},"action":{"type":"expire"}}]}' >/dev/null
fi

echo "==> Session secret (SSM SecureString, created once)"
if ! aws ssm get-parameter --name "$SECRET_PARAM" >/dev/null 2>&1; then
  aws ssm put-parameter --name "$SECRET_PARAM" --type SecureString \
    --value "$(openssl rand -base64 48)" >/dev/null
fi

echo "==> Build + push ${IMAGE_URI}"
if ! aws ecr describe-images --repository-name "$REPO" --image-ids imageTag="$TAG" >/dev/null 2>&1; then
  aws ecr get-login-password | docker login --username AWS --password-stdin "$REGISTRY" >/dev/null
  # Lambda requires a single-platform Docker v2 manifest: disable buildx provenance/SBOM
  # attestations, which would otherwise turn the push into an OCI index Lambda rejects.
  docker buildx build --platform linux/arm64 --provenance=false --sbom=false \
    -t "$IMAGE_URI" --push "$ROOT"
fi

deploy() {
  aws cloudformation deploy \
    --stack-name "$STACK_NAME" \
    --template-file "$ROOT/infra/template.yaml" \
    --capabilities CAPABILITY_IAM \
    --no-fail-on-empty-changeset \
    --parameter-overrides \
      ImageUri="$IMAGE_URI" \
      GoogleClientId="$GOOGLE_CLIENT_ID" \
      AlertEmail="$ALERT_EMAIL" \
      SessionSecretParam="$SECRET_PARAM" \
      MonthlyBudgetUsd="${MONTHLY_BUDGET_USD:-15}" \
      DomainName="${DOMAIN_NAME:-}" \
      AcmCertificateArn="${ACM_CERT_ARN:-}" \
      SiteOrigin="$1" \
      WebAclArn="${WEB_ACL_ARN}" \
      ${EXTRA_PARAMS:-}
}

output() {
  aws cloudformation describe-stacks --stack-name "$STACK_NAME" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text 2>/dev/null || true
}

# If the distribution was subscribed to a CloudFront flat-rate plan (console), the plan
# attached a WAF web ACL. Pass it through so this deploy doesn't try to detach it.
WEB_ACL_ARN=""
DIST_ID="$(output DistributionId)"
if [[ -n "$DIST_ID" && "$DIST_ID" != "None" ]]; then
  WEB_ACL_ARN="$(aws cloudfront get-distribution-config --id "$DIST_ID" \
    --query 'DistributionConfig.WebACLId' --output text 2>/dev/null || true)"
  [[ "$WEB_ACL_ARN" == "None" ]] && WEB_ACL_ARN=""
fi

SITE_ORIGIN="$(output SiteUrl)"
[[ "$SITE_ORIGIN" == "None" ]] && SITE_ORIGIN=""
echo "==> Deploy stack ${STACK_NAME}"
deploy "$SITE_ORIGIN"

# First deploy: the CloudFront domain only exists after the stack is created, so deploy
# once more to give the app (CSRF origin check) and S3 CORS the real site origin.
NEW_ORIGIN="$(output SiteUrl)"
if [[ "$NEW_ORIGIN" != "$SITE_ORIGIN" ]]; then
  echo "==> Second pass: setting site origin to ${NEW_ORIGIN}"
  deploy "$NEW_ORIGIN"
fi

echo
echo "Deployed: ${NEW_ORIGIN}"
echo "Add ${NEW_ORIGIN} as an Authorized JavaScript origin on the Google OAuth client."
