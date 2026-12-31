import { describe, expect, it, vi } from 'vitest'

import { createChatStream } from '@/modules/chat/completion/stream'

function chunk(content: null | string, finishReason: null | string = null) {
  return {
    choices: [{ delta: { content }, finish_reason: finishReason }],
  }
}

async function* chunks(...values: object[]) {
  for (const value of values) {
    yield value
  }
}

async function collect(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let text = ''

  for (;;) {
    const result = await reader.read()

    if (result.done) {
      break
    }

    text += decoder.decode(result.value, { stream: true })
  }

  return text
    .split('\n')
    .filter(Boolean)
    .map(line => JSON.parse(line) as object)
}

describe('createChatStream', () => {
  it('streams deltas and a completion event', async () => {
    const abort = vi.fn()
    const stream = createChatStream(
      chunks(chunk('Hello'), chunk(' world', 'stop')) as never,
      abort,
    )

    const events = await collect(stream)

    expect(events).toEqual([
      { content: 'Hello', type: 'delta' },
      { content: ' world', type: 'delta' },
      { type: 'done' },
    ])

    expect(abort).toHaveBeenCalled()
  })

  it('treats truncated or empty replies as retryable failures', async () => {
    for (const values of [
      [chunk('partial', 'length')],
      [chunk('   ', 'stop')],
      [],
    ]) {
      const events = await collect(
        createChatStream(chunks(...values) as never, () => {}),
      )

      expect(events.at(-1)).toEqual({ type: 'error' })
      expect(events).not.toContainEqual({ type: 'done' })
    }
  })

  it('emits an error event when the upstream throws', async () => {
    const upstream = (async function* () {
      yield chunk('partial')
      throw new Error('network')
    })()

    const events = await collect(createChatStream(upstream as never, () => {}))

    expect(events).toEqual([
      { content: 'partial', type: 'delta' },
      { type: 'error' },
    ])
  })
})
