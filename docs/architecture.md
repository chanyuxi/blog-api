# Blog API architecture

The Vite frontend and the NestJS API deploy independently. The API owns authentication, PostgreSQL, object storage, AI streaming and rate limiting.

## Local development

Use Node.js 24.24 or a newer supported version listed in package.json, with pnpm 12.11.2. Run `pnpm install --frozen-lockfile`, copy `.env.example` to `.env` and supply a local PostgreSQL URL and a randomly generated auth secret. Run `pnpm db:migrate` against the empty database, then `pnpm start:dev`. The server listens on the loopback interface.

| Command | Purpose |
| --- | --- |
| `pnpm lint` | Check code with Antfu ESLint, TypeScript type information and a zero-warning threshold. |
| `pnpm lint:fix` | Apply ESLint fixes. Review changes before committing. |
| `pnpm format:check` | Check formatting without writing files. |
| `pnpm check` | Run lint, formatting checks, type checking, unit and HTTP tests, then compile the application. |

The HTTP tests use a disconnected database and in-memory throttling. Before deploying a migration, verify it separately against a disposable PostgreSQL database.

## HTTP routes

Public routes are anonymous and cached where noted; `/api/me/*` routes require a better-auth session.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health/live` | Process liveness |
| `GET` | `/api/health/ready` | PostgreSQL / Redis readiness |
| `*` | `/api/auth/*` | Better Auth endpoints (native responses and cookies) |
| `POST` | `/api/chat` | Stream an AI chat reply as NDJSON |
| `GET` | `/api/posts` | Published posts list, search and pagination |
| `GET` | `/api/posts/:slug` | Published post detail by slug |
| `GET` | `/api/me` | Current auth user and profile |
| `PUT` | `/api/me/profile` | Complete or update the current profile |
| `GET` | `/api/me/posts` | Current user's posts (drafts and published) |
| `POST` | `/api/me/posts` | Create a draft post |
| `GET` | `/api/me/posts/:id` | Editor payload for a post the caller may edit |
| `PATCH` | `/api/me/posts/:id` | Update a post with optimistic version check |
| `POST` | `/api/me/posts/:id/publish` | Publish a draft (idempotent) |
| `DELETE` | `/api/me/posts/:id` | Soft-delete a post |
| `GET` | `/api/site/stats` | Site summary: `posts`, `users`, `views`, `likes` |
| `POST` | `/api/site/views` | Record a page view, returns `{ views }` |
| `GET` | `/api/site/likes` | Site-wide anonymous likes, returns `{ likes }` |
| `POST` | `/api/site/likes` | Increment site-wide likes, returns `{ likes }` |

## Request lifecycle

Express assigns `X-Request-Id`, applies Helmet, checks origins on writes and bounds JSON size. Nest guards apply throttling and authenticate protected routes. Zod validates request data before controllers call feature services.

- JSON routes under `/api` return `{ data, meta }` on success and `{ error, meta }` on failure. The request ID in `meta.requestId` matches the response header. Validation errors can include `error.fields`.
- Better Auth handles `/api/auth/*` directly with its own cookies, responses and rate limits. Set the browser client to send credentials and use same-site HTTPS origins for the frontend and API.
- `POST /api/chat` returns newline-delimited JSON on success. The client should ignore blank heartbeat lines. Upstream output is capped at 1024 tokens and prompts stay within 40,000 characters; anonymous callers are limited to 6 requests per minute per IP.
- Public reads (`GET /api/posts`, `GET /api/posts/:slug`, `GET /api/site/stats`, `GET /api/site/likes`) carry a 30-second public cache with stale-while-revalidate, so writes can take up to about 90 seconds to appear through caches.
- `POST /api/site/likes` and `POST /api/site/views` are best-effort anonymous counters protected only by origin checks and per-IP throttling; they are not deduplicated per visitor. With Redis configured they increment counters there and flush daily snapshots to PostgreSQL once a minute and on shutdown; without Redis they write directly to the daily rollup table.

## Persistence and operations

PostgreSQL is authoritative. Drizzle schemas live in `src/db/schema` and reviewed SQL migrations in `drizzle`. Better Auth owns the `auth` schema; app-owned tables live in the `app` schema. Content is stored in `app.entries` with a `kind` discriminator, Markdown source, tags in `app.tags`/`app.entry_tags`, and a rebuildable compiled Markdown cache in `app.entry_renders`. Creating a post locks the author's `app.author_quotas` row before checking the 100-post quota, and soft deletion releases the quota. Optimistic version checks protect edits. A stale save returns HTTP 409.

Per-user likes live in `app.entry_likes` with foreign keys to both the entry and the auth user. Anonymous site likes and views are often buffered in Redis and flushed into `app.site_metrics_daily`; blog and user totals are trigger-maintained in `app.site_counters`, so public stats do not scan content or auth tables. The initial migration is a clean baseline for this schema, including `pg_trgm` indexes, update triggers and counter triggers; databases from the earlier prototype must be recreated or migrated manually before applying it.

Compiled Markdown content is cached as HAST JSON and embeds Tailwind utility classes from the presentation passes. The frontend must include those classes in its Tailwind scan or safelist, and changing presentation styles requires bumping `MARKDOWN_COMPILER_VERSION` so stored posts recompile.

## API contracts

The API consumes `@chanyuxi/blog-contracts` through `workspace:*`, while the separate frontend consumes the published npm package. Edit public schemas, field limits, error codes and serialized Markdown node types in `packages/contracts/src`. Keep server policies, persistence and Markdown compilation in the API.

`pnpm changeset` can version the private API package and the published contracts package independently. `pnpm changeset:version` updates both changelogs, and `pnpm changeset publish` publishes only `@chanyuxi/blog-contracts`. `pnpm build:contracts` builds the workspace package; the API build, development server, tests, type check and schema tools run it before loading contracts. Restart watch sessions after editing contracts. Deploy `packages/contracts/package.json` and `packages/contracts/dist` with the workspace dependencies and API output.

## Deployment

The [deployment guide](deployment.md) covers the initial installation and rollback. Each repository publishes an image to Docker Hub on pushes to `prod`. A restricted SSH command receives only a digest. The server serializes releases, pulls the named service, runs migrations from the new API image on API releases and records the digest after Compose reports the target healthy. A single replica can briefly stop serving during replacement. Restore the database separately if a migration breaks compatibility.

While the domain awaits ICP filing, Caddy serves a single IP origin: `/api/*` reaches `api:3000` on the edge network and every other request goes to `web:8080` on the isolated frontend network. After filing, Vercel serves `chanyuxi.space` and Caddy serves `chanyuxi.top` back through `web:8080`; both API origins terminate at Caddy and reach `api:3000`. The internal backend network connects the API to PostgreSQL and Redis. Only Caddy publishes host ports. The API listens on loopback in development and `0.0.0.0` in Compose.

The production stack requires HTTPS `BETTER_AUTH_URL`, the frontend origins in `CORS_ORIGINS`, Redis and SMTP. `BETTER_AUTH_SECONDARY_URL` is optional and only restores the second API host. Better Auth selects the host for email links using the configured API hosts. Caddy preserves Host. Each site uses its own host-only cookies while sharing accounts and data. Omitting the second URL preserves single-origin authentication.

When `REDIS_URL` is configured, API throttling, Better Auth sessions/rate limits and session secondary storage are shared across replicas through Redis. Throttling fails closed: a Redis outage makes requests return 503 until connectivity returns, and `/api/health/ready` reports not ready. Storage and AI configuration are read through the validated `ConfigService`; configuring only one of `AI_API_KEY`/`AI_BASE_URL` or only part of the `STORAGE_*` set fails startup.

Profile setup is repeatable so interrupted flows can be retried. The auth account name seeds `displayName` only while the profile has no chosen display name; replacing an avatar removes the previous object after the database write succeeds, and a failed write cleans up the new upload.

Use `/api/health/live` for process liveness and `/api/health/ready` for database readiness and Redis connectivity when configured. SMTP, object storage and the AI provider require separate checks.
