import type { AppConfig } from '@/core/config'
import type { ChatTurn } from '@chanyuxi/blog-contracts/chat'

import { MAX_CHAT_CONTEXT_MESSAGES } from '@chanyuxi/blog-contracts/chat'
import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import OpenAI from 'openai'

import {
  MAX_CHAT_CONTEXT_CHARACTERS,
  MAX_CHAT_OUTPUT_TOKENS,
} from '@/shared/constants/chat'

import { toChatStream } from './chat.stream'

const SYSTEM_PROMPT = [
  'You are a helpful assistant. Answer clearly in plain text paragraphs.',
  'Keep paragraphs short and separate them with one blank line.',
  'Do not use Markdown, HTML, headings, lists, tables, block quotes, backticks, or code fences.',
  'If code or a formula is essential, write it as unformatted plain text.',
  'Match the user\'s language unless they request another language.',
].join(' ')

// Bound the entire upstream stream.
const REQUEST_TIMEOUT_MS = 270_000

interface ChatConfig {
  apiKey: string
  baseURL: string
  model: string
}

@Injectable()
export class ChatService {
  private readonly chatConfig: ChatConfig | undefined

  private readonly client: OpenAI | undefined

  constructor(@Inject(ConfigService) config: ConfigService<AppConfig, true>) {
    this.chatConfig = readConfig(config)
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

    const context = selectRecentMessages(messages)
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

      return toChatStream(stream, () => providerController.abort())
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

/** Keeps recent complete exchanges within a predictable prompt size. */
export function selectRecentMessages(messages: ChatTurn[]) {
  const context = messages.slice(-MAX_CHAT_CONTEXT_MESSAGES)
  let characters = context.reduce(
    (total, message) => total + message.content.length,
    0,
  )

  while (context.length > 1 && characters > MAX_CHAT_CONTEXT_CHARACTERS) {
    // Remove the oldest exchange as a pair.
    const removed = context.splice(0, 2)

    characters -= removed.reduce(
      (total, message) => total + message.content.length,
      0,
    )
  }

  return context
}

function createClient(config: ChatConfig): OpenAI {
  return new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseURL,
    maxRetries: 0,
  })
}

function readConfig(
  config: ConfigService<AppConfig, true>,
): ChatConfig | undefined {
  const apiKey = config.get('AI_API_KEY', { infer: true })
  const rawBaseURL = config.get('AI_BASE_URL', { infer: true })
  const model = config.get('AI_MODEL', { infer: true })

  if (apiKey === undefined || rawBaseURL === undefined) {
    return undefined
  }

  return { apiKey, baseURL: rawBaseURL.replace(/\/+$/, ''), model }
}
