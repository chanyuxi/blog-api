import { ApiErrorCode } from '@chanyuxi/blog-contracts/api'

import { HttpError } from '@/core/http/error'

import { MAX_POSTS_PER_USER } from '../limits'

export function postForbidden() {
  return HttpError.forbidden('You do not have permission to edit this post')
}

export function postLimitReached() {
  return HttpError.limitExceeded(
    `You have reached the limit of ${MAX_POSTS_PER_USER} posts`,
  )
}

export function postNotFound() {
  return HttpError.notFound('Post not found')
}

export function slugTaken() {
  return HttpError.conflict(
    'This slug is already taken. Choose another one.',
    [{ code: ApiErrorCode.Conflict, path: 'slug' }],
  )
}

export function versionConflict() {
  return HttpError.versionConflict(
    'This post changed elsewhere. Reload it and try again.',
  )
}
