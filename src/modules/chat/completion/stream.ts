import type { ChatStreamEvent } from '@chanyuxi/blog-contracts/chat'
import type OpenAI from 'openai'

import { Logger } from '@nestjs/common'

const logger = new Logger('ChatStream')

/** The SDK parses SSE; the browser receives only text, completion, or failure. */
export function toChatStream(
  upstream: AsyncIterable<OpenAI.ChatCompletionChunk>,
  abortProvider: () => void,
) {
  const encoder = new TextEncoder()
  let cancelled = false

  return new ReadableStream<Uint8Array>({
    cancel() {
      cancelled = true
      abortProvider()
    },

    async start(controller) {
      const send = (event: ChatStreamEvent) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
      }

      // Blank lines keep an idle connection active while a model is thinking.
      const heartbeat = setInterval(() => {
        if (cancelled) {
          return
        }

        try {
          controller.enqueue(encoder.encode('\n'))
        }
        catch {
          cancelled = true
          abortProvider()
        }
      }, 15_000)

      try {
        await forwardReply(upstream, send, () => cancelled)
      }
      catch (error) {
        if (!cancelled) {
          logger.error(
            'AI stream failed',
            error instanceof Error ? error.stack : undefined,
          )

          send({ type: 'error' })
        }
      }
      finally {
        clearInterval(heartbeat)
        abortProvider()

        if (!cancelled) {
          controller.close()
        }
      }
    },
  })
}

async function forwardReply(
  upstream: AsyncIterable<OpenAI.ChatCompletionChunk>,
  send: (event: ChatStreamEvent) => void,
  isCancelled: () => boolean,
) {
  let completed = false
  let hasText = false

  for await (const chunk of upstream) {
    if (isCancelled()) {
      return
    }

    const choice = chunk.choices?.[0]
    const delta = choice?.delta?.content ?? ''

    if (delta) {
      hasText ||= Boolean(delta.trim())
      send({ content: delta, type: 'delta' })
    }

    // Token-limited or filtered replies remain retryable, not complete.
    if (choice?.finish_reason === 'stop') {
      completed = true
    }
  }

  if (isCancelled()) {
    return
  }

  if (!completed || !hasText) {
    throw new Error('AI stream ended without a complete answer')
  }

  send({ type: 'done' })
}
