# @chanyuxi/blog-contracts

## 0.4.0

### Minor Changes

- f7a2f4d: Replace `slug` with the post UUID (`id`) for posts, comments, and likes.

  Export slug mappings before migration `0002` drops slugs without redirects.
- f7a2f4d: Share cursor pagination across posts and comments.

  Import query and response schemas from `@chanyuxi/blog-contracts/pagination`.

### Patch Changes

- a245081: Ship TypeScript sources, source maps, and declaration maps.
  Rebuild contracts on file changes during API development.

## 0.2.0

### Minor Changes

- Import `ApiErrorCode` from `@chanyuxi/blog-contracts/api` in place of feature-specific codes. The error schema validates these codes and distinguishes `VERSION_CONFLICT` from `CONFLICT`. The new `/interactions` export covers post likes and comments.
