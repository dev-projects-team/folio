<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Deploy and hosting (read before deploying)

- Production: https://folio-team.vercel.app — Vercel project `folio-team` on a teammate's account (since 2026-11-20).
- Deploy with `scripts/deploy.sh` only. It deploys the committed HEAD with the token in `~/.config/vercel/friend.token`.
- Never run a bare `vercel deploy` here: the old `folio` project on account `logesh-153` is paused (fair use) until 2026-12-18 and the deploy fails with "Your Team exceeded our fair use limits".
- Tracker data (tasks, projects, daily logs) lives in the content repo under `.folio/` — see SPEC.md, section "Tracker".
- UI rule: no browser-default controls. Use `components/tracker/controls.tsx` (Select, DateField, TextArea, TextField, Combobox, Switch, confirm modal, toasts). Light and dark themes: colors come from CSS variables in `app/globals.css`.
