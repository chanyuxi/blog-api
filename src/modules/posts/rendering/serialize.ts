import type {
  CompiledMarkdownElement,
  CompiledMarkdownNode,
} from '@chanyuxi/blog-contracts/markdown'
import type { Content, Element, Root } from 'hast'

export function serializeChildren(root: Root): CompiledMarkdownNode[] {
  return root.children.flatMap(serializeNode)
}

function serializeNode(node: Content): CompiledMarkdownNode[] {
  if (node.type === 'text') {
    return [node.value]
  }

  if (node.type !== 'element') {
    return []
  }

  return [
    {
      children: node.children.flatMap(serializeNode),
      properties: serializeProperties(node.properties),
      tag: node.tagName,
    },
  ]
}

/** Join HAST class lists into strings for the renderer. */
function serializeProperties(properties: Element['properties']) {
  return Object.fromEntries(
    Object.entries(properties).flatMap(([key, value]) => {
      if (value === null || value === undefined) {
        return []
      }

      return [[key, Array.isArray(value) ? value.join(' ') : value]]
    }),
  ) as CompiledMarkdownElement['properties']
}
