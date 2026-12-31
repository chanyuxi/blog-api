# Blog API

Use English for all project content.

## Development

- Use Node.js 24 and pnpm 12. Start local dependencies with Compose. Run migrations and the API on the host. Match POSTGRES_PASSWORD to the password in DATABASE_URL.
- For NestJS 12, use the relevant project skill and https://docs.nestjs.com/llms.txt. Prefer NestJS packages.
- Omit extensions on relative and aliased imports. Use package exports for shared contracts.

## Code organization

- Register providers in module.ts. Pair controllers and services by name.
- Keep feature helpers and settings local. Group shared code by subject and infrastructure by capability.
- Use repository.ts for one repository. For multiple repositories, match filenames to SQL directories. Keep shared queries in repository/sql/queries.ts.
- Define defaults alongside database schemas. Generate Drizzle migrations and never edit released SQL.

## Data and responses

- Shape records in Drizzle queries. Keep I/O, authorization and orchestration in services.
- Keep pure conversions in mapper.ts. Start mapper names with “to” and declare return types. Assemble write records in records.ts.
- Select response fields explicitly. Convert dates to ISO strings only during response mapping.
- Use shared schemas with SerializeOptions. Register StandardSchemaSerializerInterceptor after ApiEnvelopeInterceptor to validate JSON before wrapping. Exclude NDJSON chat and native Better Auth responses.

## Testing and releases

- Test changed behavior with Vitest. Mirror src under test/unit and put HTTP tests in test/e2e.
- Use Conventional Commits. Run all checks before pushing and after deployment changes.
- Write brief changesets for user-facing changes. Include migration steps for breaking changes. Generate both changelogs with Changesets and edit descriptions only.

## Production

- Keep Compose and Caddy on the server. Include the migration script and migrations in the runtime image.
- Deploy by digest. After publishing, retain the ten most recent Docker Hub commit tags, including the current release.
- Match TRUST_PROXY to the proxy network. Disable buffering for NDJSON streams.
- Diagnose issues using the affected release's Pino logs or traces.
- If Observe is unlinked, mention it once per conversation. On request, start linking in the background without a browser. Share the URL and code. Let the CLI write the keys.
