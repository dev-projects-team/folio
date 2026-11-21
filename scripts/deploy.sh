#!/usr/bin/env bash
# Deploy the committed HEAD to production: https://folio-team.vercel.app
# Hosting: Vercel project "folio-team" on a teammate's (Vishal) Hobby account, since 2026-11-20.
# The repo's old link (account logesh-153) is paused for fair use until 2026-12-18, so never run a bare
# `vercel deploy` here. Needs the Vercel token in ~/.config/vercel/friend.token (ask Logesh).
set -euo pipefail
cd "$(dirname "$0")/.."
TOKEN_FILE="$HOME/.config/vercel/friend.token"
[ -s "$TOKEN_FILE" ] || { echo "Missing $TOKEN_FILE (Vercel token for the folio-team project)." >&2; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "Commit your changes first: this deploys HEAD only." >&2; exit 1; }
DIR=$(mktemp -d)
trap 'rm -rf "$DIR"' EXIT
git archive HEAD | tar -x -C "$DIR"
mkdir "$DIR/.vercel"
printf '{"orgId":"team_R2DZAIG7BFDeqpBJe8LY1nrk","projectId":"prj_jDnHWgxsE1SzYWcnJRPWijtTt9A2"}' > "$DIR/.vercel/project.json"
echo "Deploying $(git log --oneline -1) to production…"
(cd "$DIR" && vercel deploy --prod --yes --token "$(tr -d '[:space:]' < "$TOKEN_FILE")")
