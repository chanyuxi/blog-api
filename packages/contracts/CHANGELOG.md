# @chanyuxi/blog-contracts

## 0.2.0

### Minor Changes

- Import `ApiErrorCode` from `@chanyuxi/blog-contracts/api` in place of feature-specific codes. The error schema validates these codes and distinguishes `VERSION_CONFLICT` from `CONFLICT`. The new `/interactions` export covers post likes and comments.
