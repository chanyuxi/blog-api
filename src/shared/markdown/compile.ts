import type { CompileMarkdownOptions, MarkdownMode, MarkdownPresentation } from './interface'

import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import { unified } from 'unified'

import { changelogPresentation } from './presentation/changelog'
import { poetryPresentation } from './presentation/poetry'
import { postPresentation } from './presentation/post'
import { serializeChildren } from './serialize'

/**
 * Bump whenever the compiled node shape changes, so database-backed posts
 * know their cached `content_json` must be rebuilt.
 */
export const MARKDOWN_COMPILER_VERSION = 2

const presentations: Record<MarkdownMode, MarkdownPresentation> = {
  changelog: changelogPresentation,
  poetry: poetryPresentation,
  post: postPresentation,
}

/** Compiles Markdown into the serialized node tree the renderer consumes. */
export async function compileMarkdown(
  markdown: string,
  options: CompileMarkdownOptions,
) {
  const { mode, sanitize = false } = options
  const presentation = presentations[mode]

  // Sanitize raw HTML before presentation plugins add generated attributes.
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(presentation.remarkPlugins)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)

  if (sanitize) {
    processor.use(rehypeSanitize, presentation.sanitizeSchema ?? defaultSchema)
  }

  processor.use(presentation.rehypePlugins)

  const tree = await processor.run(processor.parse(markdown))

  return serializeChildren(tree)
}
