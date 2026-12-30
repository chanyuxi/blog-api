# Changelog

## 0.2.0

### Minor Changes

- f7a2f4d: Remove the 100-post limit per author.
- f7a2f4d: Replace post slugs with UUIDs. Export slug mappings before migration `0002` drops slugs without redirects.

  Create profiles at sign-up and backfill missing ones.
- 7022b1b: Add likes, comments, and one level of replies. Include counts on posts.
- f7a2f4d: Return `201 Created` for post creation, publishing, site likes, views, and NDJSON chat.
- eca930d: Use `ApiErrorCode` from `@chanyuxi/blog-contracts/api`.
  Stale edits return `VERSION_CONFLICT`.
  For `INVALID_REQUEST` on replies, check `error.fields` for `parentId`.

### Patch Changes

- f7a2f4d: Fix skipped posts and comments when timestamps differ by microseconds.

  Export shared cursor schemas from `@chanyuxi/blog-contracts/pagination`.
- d37cc0d: Require SMTP only for verification and password reset emails.
- Updated dependencies [a245081]
- Updated dependencies [f7a2f4d]
- Updated dependencies [f7a2f4d]
  - @chanyuxi/blog-contracts@0.4.0

## 0.1.1

### Minor Changes

- 4cfd30c: Initialize blog-api with Docker deployment
