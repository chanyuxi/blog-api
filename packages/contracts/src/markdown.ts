import { z } from 'zod'

export interface CompiledMarkdownElement {
  children: CompiledMarkdownNode[]
  properties: Record<string, boolean | number | string>
  tag: string
}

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
