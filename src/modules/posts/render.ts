import type {
  PostDetailRecord,
  PostRenderInput,
  PublicPostsRepositoryPort,
} from './interface'

import { createHash } from 'node:crypto'

import {
  compileMarkdown,
  MARKDOWN_COMPILER_VERSION,
} from '@/shared/markdown/compile'

export async function compilePost(
  contentMd: string,
  sourceHash = hashContent(contentMd),
): Promise<PostRenderInput> {
  const contentJson = await compileMarkdown(contentMd, {
    mode: 'post',
    sanitize: true,
  })

  return { compilerVersion: MARKDOWN_COMPILER_VERSION, contentJson, sourceHash }
}

export async function readPostContent(
  post: PostDetailRecord,
  repository: Pick<PublicPostsRepositoryPort, 'updateCompiled'>,
) {
  const sourceHash = hashContent(post.contentMd)

  if (
    post.compilerVersion === MARKDOWN_COMPILER_VERSION
    && post.sourceHash === sourceHash
    && post.contentJson !== null
  ) {
    return post.contentJson
  }

  const render = await compilePost(post.contentMd, sourceHash)

  await repository.updateCompiled(post.id, render, post.version)

  return render.contentJson
}

function hashContent(contentMd: string) {
  return createHash('sha256').update(contentMd).digest('hex')
}
