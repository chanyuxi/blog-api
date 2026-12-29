---
"@chanyuxi/blog-api": minor
---

Use the default NestJS success status of `201 Created` for POST routes. Clients that check for `200 OK` must now accept `201` for `/api/me/posts`, `/api/me/posts/:id/publish`, `/api/site/likes`, `/api/site/views` and `/api/chat`. Chat responses still stream NDJSON.
