import type { PostEditorRecord, PostUpdatePatch } from '../interface'
import type { UpdatePostRequest } from '@chanyuxi/blog-contracts/posts'

import { MARKDOWN_COMPILER_VERSION } from '../rendering/compile'
import { compilePost } from '../rendering/render'

import { normalizeDescription, normalizeTags } from './normalization'

export async function buildPatch(
  post: PostEditorRecord,
  request: UpdatePostRequest,
): Promise<PostUpdatePatch> {
  const patch: PostUpdatePatch = {}

  if (request.title !== undefined && request.title !== post.title) {
    patch.title = request.title
  }

  if (request.description !== undefined) {
    const description = normalizeDescription(request.description)

    if (description !== post.description) {
      patch.description = description
    }
  }

  if (request.tags !== undefined) {
    const tags = normalizeTags(request.tags)

    if (!sameTags(tags, post.tags)) {
      patch.tags = tags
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

function sameTags(left: string[], right: string[]) {
  return (
    left.length === right.length
    && left.every((value, index) => value === right[index])
  )
}
