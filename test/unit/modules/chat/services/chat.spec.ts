import type { AppConfig } from '@/core/config/env'
import type { ConfigService } from '@nestjs/config'

import { describe, expect, it, vi } from 'vitest'

import {
  ChatService,
  ChatUnavailableError,
} from '@/modules/chat/services/chat'

interface CompletionOptions {
  signal?: AbortSignal
}

interface CompletionRequest {
  max_tokens: number
  messages: Array<{ content?: string, role: string }>
  model: string
  stream: boolean
}

const createCompletion = vi.hoisted(() =>
  vi.fn<
    (
      request: CompletionRequest,
      options: CompletionOptions,
    ) => Promise<AsyncIterable<unknown>>
  >(),
)

vi.mock('openai', () => ({
  default: class {
    chat = { completions: { create: createCompletion } }
  },
}))

function config(values: Record<string, string | undefined>) {
  return {
    get: (key: string) => values[key],
  } as unknown as ConfigService<AppConfig, true>
}

describe('chat service', () => {
  it('reports unavailable when the provider is not configured', async () => {
    const service = new ChatService(config({}))

    await expect(
      service.streamChat(
        [{ content: 'Hi', role: 'user' }],
        new AbortController().signal,
      ),
    ).rejects.toBeInstanceOf(ChatUnavailableError)
  })

  it('bounds output tokens and keeps the fixed system prompt', async () => {
    createCompletion.mockResolvedValue(
      (async function* () {
        yield {
          choices: [{ delta: { content: 'Hello' }, finish_reason: 'stop' }],
        }
      })(),
    )

    const service = new ChatService(
      config({
        AI_API_KEY: 'key',
        AI_BASE_URL: 'https://provider.example/v1/',
        AI_MODEL: 'test-model',
      }),
    )

    const stream = await service.streamChat(
      [{ content: 'Hi', role: 'user' }],
      new AbortController().signal,
    )

    const [request, options] = createCompletion.mock.calls[0] ?? []

    expect(request).toMatchObject({
      max_tokens: 1024,
      model: 'test-model',
      stream: true,
    })

    expect(request?.messages[0]).toMatchObject({ role: 'system' })
    expect(request?.messages[1]).toEqual({ content: 'Hi', role: 'user' })
    expect(options?.signal).toBeInstanceOf(AbortSignal)
    await stream.cancel()
  })
})
