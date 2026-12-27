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
url=$(git remote get-url origin)
# Take the repository name from the remote, not the checkout directory: Pages paths are
# case-sensitive, so /festival-crowd-hunt/ would 404 every asset under /Festival-Crowd-Hunt/.
repo=$(printf '%s' "$url" | sed -E 's#.*github\.com[:/][^/]+/([^/]+)$#\1#; s#\.git$##')

echo "building with base /$repo/ ..."
VITE_STATIC=1 npm run build -- --base="/$repo/"

out=$(mktemp -d)
cp -a "$root/dist/." "$out/"
touch "$out/.nojekyll"

# This repository uses sha256 object ids, so the publish repo must match it or the push is refused
# with "the receiving end does not support this repository's hash algorithm".
git -C "$out" init -q --object-format=sha256 -b gh-pages
git -C "$out" add -A
git -C "$out" -c user.name="${GIT_AUTHOR_NAME:-deploy}" -c user.email="${GIT_AUTHOR_EMAIL:-deploy@localhost}" \
  commit -q -m "Static build $(date -u +%Y-%m-%dT%H:%MZ)"
git -C "$out" push --force "$url" gh-pages

echo "published: https://$(printf '%s' "$url" | sed -E 's#.*github\.com[:/]([^/]+)/.*#\1#').github.io/$repo/"
