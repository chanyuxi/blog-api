import type { ChatConfig } from '../interface'
import type { AppConfig } from '@/core/config/env'
import type { ChatTurn } from '@chanyuxi/blog-contracts/chat'

import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import OpenAI from 'openai'

import { takeRecentMessages } from '../completion/context'
import { MAX_CHAT_OUTPUT_TOKENS } from '../completion/limits'
import { createChatStream } from '../completion/stream'

const SYSTEM_PROMPT = [
  'You are a helpful assistant. Answer clearly in plain text paragraphs.',
  'Keep paragraphs short and separate them with one blank line.',
  'Do not use Markdown, HTML, headings, lists, tables, block quotes, backticks, or code fences.',
  'If code or a formula is essential, write it as unformatted plain text.',
  'Match the user\'s language unless they request another language.',
].join(' ')

// Bound the entire upstream stream.
const REQUEST_TIMEOUT_MS = 270_000

@Injectable()
export class ChatService {
  private readonly chatConfig: ChatConfig | undefined

  private readonly client: OpenAI | undefined

  constructor(
    @Inject(ConfigService) configService: ConfigService<AppConfig, true>,
  ) {
    this.chatConfig = readConfig(configService)
    this.client = this.chatConfig ? createClient(this.chatConfig) : undefined
  }

  // The request schema validates the shape and per-message limits; the
  // trimming below only keeps the prompt within a predictable budget.
  async streamChat(
    messages: ChatTurn[],
    signal: AbortSignal,
  ): Promise<ReadableStream<Uint8Array>> {
    const chatConfig = this.chatConfig
    const client = this.client

    if (!chatConfig || !client) {
      throw new ChatUnavailableError()
    }

    const context = takeRecentMessages(messages)
    const providerController = new AbortController()

    try {
      // Keep the timeout active until the response stream finishes.
      const requestSignal = AbortSignal.any([
        providerController.signal,
        signal,
        AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      ])

      const stream = await client.chat.completions.create(
        {
          // The browser supplies conversational turns, never the system prompt
          // or model. The fixed server instruction comes before the context.
          max_tokens: MAX_CHAT_OUTPUT_TOKENS,
          messages: [{ content: SYSTEM_PROMPT, role: 'system' }, ...context],
          model: chatConfig.model,
          stream: true,
        },
        { signal: requestSignal },
      )

      return createChatStream(stream, () => providerController.abort())
    }
    catch (error) {
      providerController.abort()
      throw error
    }
  }
}

export class ChatUnavailableError extends Error {
  constructor() {
    super('AI Chat is missing required server environment variables')
    this.name = 'ChatUnavailableError'
  }
}

function createClient(config: ChatConfig): OpenAI {
  return new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseUrl,
    maxRetries: 0,
  })
}

function readConfig(
  config: ConfigService<AppConfig, true>,
): ChatConfig | undefined {
  const apiKey = config.get('AI_API_KEY', { infer: true })
  const rawBaseUrl = config.get('AI_BASE_URL', { infer: true })
  const model = config.get('AI_MODEL', { infer: true })

  if (apiKey === undefined || rawBaseUrl === undefined) {
    return undefined
  }

  return { apiKey, baseUrl: rawBaseUrl.replace(/\/+$/, ''), model }
}
