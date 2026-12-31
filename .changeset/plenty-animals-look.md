---
'@chanyuxi/blog-api': minor
'@chanyuxi/blog-contracts': minor
---

Add Boosts to posts and top-level comments. Run migration 0006 on empty tag tables with no published posts, replace `tags` with `hashtags`, and set `categoryId` before publishing.
