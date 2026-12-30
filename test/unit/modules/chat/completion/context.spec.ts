import { expect, it } from 'vitest'

import { selectRecentMessages } from '@/modules/chat/completion/context'
import { MAX_CHAT_CONTEXT_CHARACTERS } from '@/modules/chat/completion/limits'

it('keeps recent complete exchanges inside the character budget', () => {
  const messages = Array.from({ length: 21 }, (_, index) => ({
    content: 'a'.repeat(3_000),
    role: index % 2 === 0 ? ('user' as const) : ('assistant' as const),
  }))

  const selected = selectRecentMessages(messages)
  const total = selected.reduce(
    (sum, message) => sum + message.content.length,
    0,
  )

  expect(selected.length % 2).toBe(1)
  expect(selected[0]?.role).toBe('user')
  expect(total).toBeLessThanOrEqual(MAX_CHAT_CONTEXT_CHARACTERS)
})
