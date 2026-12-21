#!/usr/bin/env bash
set -euo pipefail

export AWS_PAGER=""
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

DRY_RUN=0
for arg in "$@"; do
  case "$arg" in
    --no-recurse) ;;
    --dry-run) DRY_RUN=1 ;;
    -h|--help) echo "Usage: ./deploy.sh [--no-recurse] [--dry-run]"; exit 0 ;;
    *) echo "Unknown argument: $arg" >&2; exit 2 ;;
  esac
done

./fixup.sh --no-recurse
npm run build
npm run validate

if [[ "$DRY_RUN" -eq 1 ]]; then
  echo "[dry-run] Would sync ./ to s3://aol.cognotik.com/ and invalidate CloudFront distribution EDKLKTHBU0FXD."
  exit 0
fi

aws s3 sync ./ s3://aol.cognotik.com/ \
  --delete \
  --exclude "node_modules/*" \
  --exclude "*/node_modules/*" \
  --exclude "e2e/*" \
  --exclude "*/e2e/*" \
  --exclude "test/*" \
  --exclude "*/test/*" \
  --exclude "tests/*" \
  --exclude "*/tests/*" \
  --exclude "test-results/*" \
  --exclude "*/test-results/*" \
  --exclude "playwright-report/*" \
  --exclude "*/playwright-report/*" \
  --exclude "logs/*" \
  --exclude "*/logs/*" \
  --exclude "target/*" \
  --exclude "*/target/*" \
  --exclude "public/*" \
  --exclude "docs/*" \
  --exclude "scripts/*" \
  --exclude "package.json" \
  --exclude "package-lock.json" \
  --exclude "tsconfig.json" \
  --exclude "webpack.config.js" \
  --exclude ".git/*" \
  --exclude "*/.git/*" \
  --exclude "android-twa/*" \
  --exclude "terraform/*" \
  --exclude "demo/*" \
  --exclude ".*" \
  --exclude ".*/*" \
  --exclude "*/.*" \
  --exclude "*/.*/*" \
  --exclude "*.sh" \
  --exclude "LICENSE"

aws cloudfront create-invalidation \
  --no-cli-pager \
  --distribution-id EDKLKTHBU0FXD \
  --paths "/*"
