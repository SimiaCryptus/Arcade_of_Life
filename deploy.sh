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

aws s3 cp --recursive ./ s3://aol.cognotik.com/ \
  --exclude "node_modules/*" \
  --exclude "test/*" \
  --exclude "public/*" \
  --exclude "docs/*" \
  --exclude "scripts/*" \
  --exclude "package.json" \
  --exclude "package-lock.json" \
  --exclude "tsconfig.json" \
  --exclude "webpack.config.js" \
  --exclude ".git/*" \
  --exclude "android-twa/*" \
  --exclude "terraform/*" \
  --exclude "demo/*" \
  --exclude ".*/*" \
  --exclude "*.sh" \
  --exclude "LICENSE"

aws cloudfront create-invalidation \
  --distribution-id EDKLKTHBU0FXD \
  --paths "/*"
