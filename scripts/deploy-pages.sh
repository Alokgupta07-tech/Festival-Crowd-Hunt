#!/usr/bin/env bash
#
# Publish the static build to GitHub Pages.
#
#   ./scripts/deploy-pages.sh
#
# Builds the game with the repository name as its base path and with VITE_STATIC=1 (a copy with no
# leaderboard server behind it), then pushes the result to the `gh-pages` branch. The one-time setup
# on GitHub is:
#
#   Settings -> Pages -> Build and deployment -> Source: Deploy from a branch
#   Branch: gh-pages   /   (root)
#
# This path needs no GitHub Actions minutes at all, which is why it also works on accounts where
# Actions are restricted.
set -euo pipefail

root=$(git rev-parse --show-toplevel)
cd "$root"
repo=$(basename "$root")
url=$(git remote get-url origin)

echo "building with base /$repo/ ..."
VITE_STATIC=1 npm run build -- --base="/$repo/"

out=$(mktemp -d)
cp -a "$root/dist/." "$out/"
touch "$out/.nojekyll"

git -C "$out" init -q -b gh-pages
git -C "$out" add -A
git -C "$out" -c user.name="${GIT_AUTHOR_NAME:-deploy}" -c user.email="${GIT_AUTHOR_EMAIL:-deploy@localhost}" \
  commit -q -m "Static build $(date -u +%Y-%m-%dT%H:%MZ)"
git -C "$out" push --force "$url" gh-pages

echo "published: https://$(git remote get-url origin | sed -E 's#.*github\.com[:/]([^/]+)/.*#\1#').github.io/$repo/"
