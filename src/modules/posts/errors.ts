import { HttpError } from '@/core/http/error'

export function invalidCategory() {
  return HttpError.invalidRequest('Select an active category', [
    { code: 'invalid_category', path: 'categoryId' },
  ])
}

export function postForbidden() {
  return HttpError.forbidden('You do not have permission to edit this post')
}

export function postNotFound() {
  return HttpError.notFound('Post not found')
}

export function versionConflict() {
  return HttpError.versionConflict(
    'This post changed elsewhere. Reload it and try again.',
  )
}
