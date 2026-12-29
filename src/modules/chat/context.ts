import type { ChatTurn } from '@chanyuxi/blog-contracts/chat'

import { MAX_CHAT_CONTEXT_MESSAGES } from '@chanyuxi/blog-contracts/chat'

import { MAX_CHAT_CONTEXT_CHARACTERS } from './limits'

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
