# Blog API

Backend API for my personal blog.

Built with NestJS, TypeScript, PostgreSQL, Drizzle ORM and Redis.

## Development

Requires Node.js 24 and pnpm 12. Copy `.env.example` to `.env`, configure `DATABASE_URL` and `AUTH_SECRET`, then run the migrations and start the dev server:

```bash
pnpm install
pnpm db:migrate
pnpm start:dev
```

Licensed under the UNLICENSED terms in `package.json`.
