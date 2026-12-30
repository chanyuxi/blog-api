import { z } from 'zod'

export interface CompiledMarkdownElement {
  /** Child nodes in document order. */
  children: CompiledMarkdownNode[]
  /** Serialized HTML properties/attributes for the element. */
  properties: Record<string, boolean | number | string>
  /** HTML tag name produced by the renderer. */
  tag: string
}

/** HAST-like node tree; strings are text nodes and elements wrap children. */
export type CompiledMarkdownNode = CompiledMarkdownElement | string

export const compiledMarkdownNodeSchema: z.ZodType<CompiledMarkdownNode> = z.lazy(() =>
  z.union([
    z.string(),
    z.object({
      children: z.array(compiledMarkdownNodeSchema),
      properties: z.record(
        z.string(),
        z.union([z.boolean(), z.number(), z.string()]),
      ),
      tag: z.string(),
    }),
  ]),
)
