# Blog API

Standalone NestJS API for the Chanyuxi blog. The Vite frontend remains separate.

## Stack

- Node.js 24, pnpm 12, NestJS 12, TypeScript 6, Rspack with SWC
- PostgreSQL and Drizzle ORM
- Better Auth with PostgreSQL sessions
- Redis-backed request limits
- Zod validation, Helmet, CORS, Pino logs, response envelopes

## Local setup

1. Use Node.js 24 and pnpm 12.
2. Copy .env.example to .env. Set DATABASE_URL and a random AUTH_SECRET of at least 32 characters.
3. Start PostgreSQL and Redis, then run pnpm install.
4. Apply reviewed migrations with pnpm db:migrate. The baseline expects a fresh database (or one migrated from the earlier prototype); it cannot be applied over the old prototype schema.
5. Start the API with pnpm start:dev.

GET /api/health/live checks process liveness. GET /api/health/ready checks PostgreSQL and Redis. Better Auth endpoints are under /api/auth. The API binds to loopback for a local reverse proxy. The full route list is documented in `docs/architecture.md`.

## Imports

Use `@/` for `src/`, including the server-side `src/shared` utilities. Use relative paths for nearby files. Omit the extension on local TypeScript imports, including imports in tests.

```ts
import { HttpError } from '@/core/http';
import { PostErrorCode } from '@chanyuxi/blog-contracts/posts';
```

## Engineering workflow

- Commit messages follow Conventional Commits and are checked by commitlint through Husky; pre-commit runs `pnpm lint`.
- Add a changeset for user-facing changes with `pnpm changeset`. Prefix its summary with `added:`, `changed:`, `fixed:`, or `removed:`.
- Generate release notes with `pnpm changeset:version` and commit the result.

## Deployment

Images are built by GitHub Actions and published to GHCR on every push to `main`. On a Linux server with Docker Compose:

1. Copy `docker-compose.yml` and `deploy/Caddyfile` to a directory such as `/srv/blog-api`.
2. Create `.env` next to the compose file (mode `600`) with:
   - compose values: `API_DOMAIN`, `IMAGE_TAG` (a `sha-<short>` tag from the workflow, or `latest`), `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, and `BLOG_API_IMAGE` if the repository is not `chanyuxi/blog-api`;
   - application values: `AUTH_SECRET`, `BETTER_AUTH_URL` and `CORS_ORIGINS` (HTTPS origins), plus SMTP and optional storage/AI settings. The compose file injects `NODE_ENV=production`, `HOST=0.0.0.0`, `TRUST_PROXY`, the PostgreSQL URL and the Redis URL.
3. Log in to GHCR if the package is private (`docker login ghcr.io`), then apply migrations once before starting the new release:

   ```bash
   docker compose pull
   docker compose --profile migrate run --rm migrate
   docker compose up -d
   ```

Caddy terminates TLS on ports 80/443 for `API_DOMAIN` and proxies to the internal `api:3000` service with response buffering disabled for chat streams. PostgreSQL and Redis stay on a private compose network; PostgreSQL data lives in the `postgres_data` volume and Redis is not persisted. The controller binds to `HOST` (default `127.0.0.1` locally, `0.0.0.0` in the container).

To roll back, set `IMAGE_TAG` to a previous `sha-<short>` tag and run `docker compose pull api migrate && docker compose up -d`. Back up PostgreSQL with `docker compose exec postgres sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > backup.sql` and test restores regularly.

Use `pnpm typecheck` to check tests as well. Run `pnpm check` before pushing; the CI and Docker workflows run the same checks on GitHub.

## Migration status

The NestJS API has Better Auth, health, posts, profile setup, likes, statistics, and chat routes. The frontend has not been redirected and Vercel has not been disabled. Move traffic after setting the production API URL and cookie domain, testing TLS and SMTP, and validating data migration.

