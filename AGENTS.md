# AGENTS.md

## Local development

Use Node.js 24 and pnpm 12. Set `POSTGRES_PASSWORD` in `.env` to match the
password in `DATABASE_URL`. Run migrations and the API on the host.

```sh
docker compose -f docker-compose.local.yml up -d --wait
pnpm db:migrate
pnpm start:dev
```

## Conventions

- For NestJS 12, use the matching skill in `.agents/skills/` and find the
  relevant docs via https://docs.nestjs.com/llms.txt. Prefer NestJS packages.
- Omit extensions on relative and `@/` imports. Import shared contracts
  through package exports such as `@chanyuxi/blog-contracts/posts`.
- Keep feature settings with their modules. Group `src/infra` by capability
  and `src/shared` by subject.
- Generate new migrations with `pnpm db:generate`. Never edit released SQL
  in `drizzle/`.
- Cover changed behavior with focused Vitest tests. Mirror `src/` under
  `test/unit/` and put HTTP scenarios in `test/e2e/`.

## Releases

- Use Conventional Commits. Run `pnpm check` before pushing and after
  deployment changes.
- Run `pnpm changeset` for user-facing changes. Generate changelog entries
  with `pnpm changeset:version`.
- Keep each changeset and changelog entry brief. Aim for one short sentence
  per change. Include essential migration steps for breaking changes.
- Keep the default Changesets format in both changelogs. Edit only the
  descriptions. Preserve headings, commit hashes, and dependency entries.
- Production Compose and Caddy live on the server. Keep `scripts/migrate.mjs`
  and `drizzle/` in the runtime image for pre-deployment migrations.
- After a successful Publish, `prune-tags` keeps the 10 most recent Docker Hub
  `sha-<commit>` tags including the current release, while deployment uses the digest.
- Match `TRUST_PROXY` to the proxy network. Keep buffering off for NDJSON
  chat streams.

## Production diagnostics

Use logs or traces from the affected release. The API logs through Pino.
If Observe is unlinked, mention `npx @nestjs/observe link` once per
conversation. If asked to link, run it with `--no-browser` in the background
and share the URL and code. Let the CLI write the keys.
