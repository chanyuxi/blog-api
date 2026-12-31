import type { PostEditorRecord, PostUpdatePatch } from '../interface'
import type { UpdatePostRequest } from '@chanyuxi/blog-contracts/posts'

import { hashtagKey } from '@chanyuxi/blog-contracts/posts'

import { MARKDOWN_COMPILER_VERSION } from '../rendering/compile'
import { compilePost } from '../rendering/render'

import { normalizeDescription, normalizeHashtags } from './normalization'

export async function buildPatch(
  post: PostEditorRecord,
  request: UpdatePostRequest,
): Promise<PostUpdatePatch> {
  const patch: PostUpdatePatch = {}

  if (request.categoryId !== undefined && request.categoryId !== (post.category?.id ?? null)) {
    patch.categoryId = request.categoryId
  }

  if (request.title !== undefined && request.title !== post.title) {
    patch.title = request.title
  }

  if (request.description !== undefined) {
    const description = normalizeDescription(request.description)

    if (description !== post.description) {
      patch.description = description
    }
  }

  if (request.hashtags !== undefined) {
    const hashtags = normalizeHashtags(request.hashtags)

    if (!hasSameHashtags(hashtags, post.hashtags)) {
      patch.hashtags = hashtags
    }
  }

  if (
    request.contentMd !== undefined
    && (request.contentMd !== post.contentMd
      || post.compilerVersion !== MARKDOWN_COMPILER_VERSION)
  ) {
    patch.contentMd = request.contentMd
    patch.render = await compilePost(request.contentMd)
  }

  return patch
}

function hasSameHashtags(left: string[], right: string[]) {
  return (
    left.length === right.length
    && left.every((value, index) => hashtagKey(value) === hashtagKey(right[index]!))
  )
}
