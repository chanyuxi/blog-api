import rehypeHighlight from 'rehype-highlight'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import remarkDirective from 'remark-directive'
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import { unified } from 'unified'

import { rehypePost, remarkPoetryDirective } from './presentation'
import { serializeChildren } from './serialize'

/**
 * Bump whenever the compiled node shape changes, so database-backed posts
 * know their cached `content_json` must be rebuilt.
 */
export const MARKDOWN_COMPILER_VERSION = 2

const postSanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    'md-poetry': ['title', 'type'],
  },
  protocols: {
    ...defaultSchema.protocols,
    href: ['http', 'https', 'mailto'],
    src: ['http', 'https'],
  },
  tagNames: [...(defaultSchema.tagNames ?? []), 'md-poetry'],
}

// Sanitize author HTML before highlighting and presentation add generated attributes.
const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkDirective)
  .use(remarkPoetryDirective)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeRaw)
  .use(rehypeSanitize, postSanitizeSchema)
  .use(rehypeHighlight)
  .use(rehypePost)

export async function compileMarkdown(markdown: string) {
  const tree = await processor.run(processor.parse(markdown))

  return serializeChildren(tree)
}
