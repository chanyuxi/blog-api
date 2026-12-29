---
"@chanyuxi/blog-api": minor
---

Replace feature-specific error codes with `ApiErrorCode` from `@chanyuxi/blog-contracts/api`.
Use `VERSION_CONFLICT` for stale edits.
Check `error.fields` for `parentId` on `INVALID_REQUEST` when replying to a comment.
