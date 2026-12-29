---
"@chanyuxi/blog-api": minor
---

Replace feature-specific error codes with `ApiErrorCode` from `@chanyuxi/blog-contracts/api`.
Use `VERSION_CONFLICT` for stale edits and `LIMIT_EXCEEDED` for author quotas.
Check `error.fields` for `slug` on `CONFLICT` and `parentId` on `INVALID_REQUEST`.
