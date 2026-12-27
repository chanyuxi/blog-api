# Blog API

Backend API for my personal blog.

Built with NestJS, TypeScript, PostgreSQL, Drizzle ORM and Redis.

## Production

Push to the protected `prod` branch to check the API and publish `blog-api` to Docker Hub. The frontend repository publishes `blog-web` independently. Enable SSH deployments only after the first manual installation. The server pins both images by digest.

See the [production setup and rollback guide](docs/deployment.md) for GitHub Actions, Docker Hub, Vercel, Debian, DNS, and the two HTTPS origins. The [architecture notes](docs/architecture.md) cover the API and its persistence model.
