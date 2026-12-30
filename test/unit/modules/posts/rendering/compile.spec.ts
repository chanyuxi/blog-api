import type { CompiledMarkdownElement, CompiledMarkdownNode } from '@chanyuxi/blog-contracts/markdown'

import { describe, expect, it } from 'vitest'

import { compileMarkdown } from '@/modules/posts/rendering/compile'

function elements(nodes: CompiledMarkdownNode[]): CompiledMarkdownElement[] {
  const result: CompiledMarkdownElement[] = []

  for (const node of nodes) {
    if (typeof node === 'string') {
      continue
    }

    result.push(node, ...elements(node.children))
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

  it('formats headings and lazy loads images in posts', async () => {
    const nodes = elements(await compileMarkdown('## Heading\n\n![Image](/photo.jpg)'))

    expect(nodes.find(node => node.tag === 'h2')?.properties.className).toContain('text-2xl')
    expect(nodes.find(node => node.tag === 'img')?.properties).toMatchObject({
      decoding: 'async',
      loading: 'lazy',
      src: '/photo.jpg',
    })
  })

  it('keeps the poetry title and formats lyric lines', async () => {
    const content = await compileMarkdown(
      ':::poetry{title="Night" type="lyric"}\nFirst line\n:::',
    )

    const nodes = elements(content)

    expect(nodes[1]?.children).toEqual(['Night'])
    expect(nodes[2]?.properties.className).toContain('text-left')
    expect(nodes.find(node => node.tag === 'p')?.children).toEqual(['First line'])
  })

  it('keeps mail links and drops unsupported link protocols', async () => {
    const nodes = elements(await compileMarkdown('[mail](mailto:test@example.com) [file](ftp://example.com)'))
    const links = nodes.filter(node => node.tag === 'a')

    expect(links[0]?.properties.href).toBe('mailto:test@example.com')
    expect(links[1]?.properties.href).toBeUndefined()
  })
})
