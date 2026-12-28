#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/.." && pwd)"

for command_name in bun npm npx; do
  if ! command -v "${command_name}" >/dev/null 2>&1; then
    echo "Required command not found: ${command_name}" >&2
    exit 1
  fi
done

if [[ -z "${CDK_DEFAULT_ACCOUNT:-}" ]]; then
  if ! command -v aws >/dev/null 2>&1; then
    echo 'Set CDK_DEFAULT_ACCOUNT or install/configure the AWS CLI to detect it.' >&2
    exit 1
  fi

  if ! CDK_DEFAULT_ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"; then
    echo 'Could not determine the AWS account. Check your AWS credentials/profile.' >&2
    exit 1
  fi
  export CDK_DEFAULT_ACCOUNT
fi

if [[ ! "${CDK_DEFAULT_ACCOUNT}" =~ ^[0-9]{12}$ ]]; then
  echo 'CDK_DEFAULT_ACCOUNT must be a 12-digit AWS account ID.' >&2
  exit 1
fi

echo "Deploying Aunt May's Brownies to AWS account ${CDK_DEFAULT_ACCOUNT}."

cd "${REPO_ROOT}/site"
bun run build

cd "${REPO_ROOT}/deployment"
npm test -- --runInBand
npx cdk deploy --all "$@"
