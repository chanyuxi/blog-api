---
'@chanyuxi/blog-api': minor
'@chanyuxi/blog-contracts': minor
---

Support comment likes and paginated replies. Replace `parentId` with `replyToId` on writes, read `rootId` and `replyTo`, and load more with `repliesNextCursor`.
