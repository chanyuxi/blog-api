import type { defaultSchema } from 'rehype-sanitize'
import type { PluggableList } from 'unified'

export interface CompileMarkdownOptions {
  /** Select the presentation applied to the compiled output. */
  mode: MarkdownMode
  /** Whether the tree must be sanitized for untrusted (database-backed) authors. */
  sanitize?: boolean
}

/** Each mode has a matching file in the presentation directory. */
export type MarkdownMode = 'changelog' | 'poetry' | 'post'

/** Pipeline extensions a presentation mode contributes to `compileMarkdown`. */
export interface MarkdownPresentation {
  /** rehype plugins running after raw-HTML parsing and sanitization. */
  rehypePlugins: PluggableList
  /** remark plugins running between GFM and the mdast-to-hast conversion. */
  remarkPlugins: PluggableList
  /** Replaces the GitHub-default schema when sanitizing untrusted input. */
  sanitizeSchema?: typeof defaultSchema
}

/**
 * Narrowed shape of a `:::poetry` directive node; remark-directive extends
 * mdast beyond its published types.
 */
export interface PoetryDirectiveNode {
  attributes?: Record<string, string | undefined>
  data?: {
    hName?: string
    hProperties?: Record<string, string | undefined>
  }
  name: string
  type: 'containerDirective'
}
