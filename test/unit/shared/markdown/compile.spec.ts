import { describe, expect, it } from 'vitest'

import { compileMarkdown } from '@/shared/markdown/compile'
import { postPresentation } from '@/shared/markdown/presentation/post/index'

interface CompiledNode {
  children: CompiledNode[]
  properties: Record<string, boolean | number | string>
  tag: string
}

function elements(nodes: unknown[]): CompiledNode[] {
  const result: CompiledNode[] = []

  for (const node of nodes) {
    if (typeof node === 'string') {
      continue
    }

    const element = node as CompiledNode

    result.push(element, ...elements(element.children))
  }

  return result
}

describe('compileMarkdown', () => {
  it('strips scripts, event handlers and dangerous links', async () => {
    const content = await compileMarkdown(
      [
        '<script>alert(1)</script>',
        '',
        '<img src="x" onerror="alert(1)">',
        '',
        '[click](javascript:alert(1))',
        '',
        '[safe](https://example.com)',
      ].join('\n'),
      { mode: 'post', sanitize: true },
    )

    const nodes = elements(content)
    const tags = nodes.map(node => node.tag)

    expect(tags).not.toContain('script')
    expect(nodes.some(node => 'onerror' in node.properties)).toBe(false)

    const links = nodes.filter(node => node.tag === 'a')

    expect(links[0]?.properties.href).toBeUndefined()
    expect(links.at(-1)?.properties).toMatchObject({
      href: 'https://example.com',
      rel: 'noreferrer',
      target: '_blank',
    })
  })

  it('expands poetry directives after sanitizing user attributes', async () => {
    const content = await compileMarkdown(
      ':::poetry{title="Night" type="lyric" onclick="alert(1)"}\nline one\n:::',
      { mode: 'post', sanitize: true },
    )

    const nodes = elements(content)
    const wrapper = nodes[0]

    expect(wrapper?.tag).toBe('div')
    expect(nodes.some(node => node.properties.onclick !== undefined)).toBe(
      false,
    )
    expect(nodes.some(node => node.tag === 'md-poetry')).toBe(false)
    expect(
      nodes.some(node =>
        String(node.properties.className ?? '').includes('select-none'),
      ),
    ).toBe(true)
  })

  it('sanitizes with the post presentation schema', () => {
    expect(postPresentation.sanitizeSchema?.protocols?.href).toEqual([
      'http',
      'https',
      'mailto',
    ])
  })
})
