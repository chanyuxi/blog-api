---
"@chanyuxi/blog-api": minor
"@chanyuxi/blog-contracts": minor
---

Use the post UUID for public details, comments and likes. Remove the slug field and its schema from the post contracts. Clients must build URLs from the returned `id` and stop sending slugs. Migration 0002 drops old slugs without redirects, so export any required URL mappings before upgrading.

Create a profile in the same PostgreSQL transaction as each account and backfill missing profiles. Posting and commenting no longer write profile data. Profile setup remains a separate step.

