---
"@chanyuxi/blog-contracts": minor
"@chanyuxi/blog-api": patch
---

Share pagination across post and comment lists and prevent skipped records when timestamps differ by microseconds. Existing cursors and validation responses remain compatible.

Export reusable query and response schemas from `@chanyuxi/blog-contracts/pagination`.
