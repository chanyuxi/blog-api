import { z } from 'zod'

export const MAX_CHAT_CONTEXT_MESSAGES = 21
export const MAX_CHAT_MESSAGE_LENGTH = 4_000
export const MAX_CHAT_ASSISTANT_MESSAGE_LENGTH = 8_000

export const chatTurnSchema = z.object({
  /** Message text; user messages have a smaller limit than assistant history. */
  content: z.string().trim().min(1).max(MAX_CHAT_ASSISTANT_MESSAGE_LENGTH),
  /** Conversation role; messages must alternate user and assistant. */
  role: z.enum(['user', 'assistant']),
})

export const chatRequestSchema = z
  .object({
    /** Conversation history; must end with one new user message. */
    messages: z.array(chatTurnSchema).min(1).max(MAX_CHAT_CONTEXT_MESSAGES),
  })
  .refine(
    ({ messages }) =>
      messages.at(-1)?.role === 'user'
      && messages.every(
        (message, index) =>
          message.role === (index % 2 === 0 ? 'user' : 'assistant')
          && (message.role !== 'user'
            || message.content.length <= MAX_CHAT_MESSAGE_LENGTH),
      ),
  )

export type ChatRequest = z.infer<typeof chatRequestSchema>
export type ChatTurn = z.infer<typeof chatTurnSchema>

/** One NDJSON line: an incremental text chunk, normal completion, or failure. */
export const chatStreamEventSchema = z.discriminatedUnion('type', [
  /** Appended to the assistant reply generated so far. */
  z.object({ content: z.string(), type: z.literal('delta') }),
  /** Assistant reply completed successfully. */
  z.object({ type: z.literal('done') }),
  /** Stream failed after it started; any partial reply is incomplete. */
  z.object({ type: z.literal('error') }),
])

export type ChatStreamEvent = z.infer<typeof chatStreamEventSchema>
