import { chatRequestSchema } from '@chanyuxi/blog-contracts/chat'
import { describe, expect, it } from 'vitest'

describe('chatRequestSchema', () => {
  it('requires alternating turns that end with a user message', () => {
    expect(
      chatRequestSchema.safeParse({
        messages: [
          { content: 'Hi', role: 'user' },
          { content: 'Hello', role: 'assistant' },
          { content: 'How are you?', role: 'user' },
        ],
      }).success,
    ).toBe(true)

    expect(
      chatRequestSchema.safeParse({
        messages: [
          { content: 'Hi', role: 'user' },
          { content: 'Hello', role: 'user' },
        ],
      }).success,
    ).toBe(false)
  })

  it('bounds assistant history and user messages', () => {
    expect(
      chatRequestSchema.safeParse({
        messages: [{ content: 'a'.repeat(64_000), role: 'assistant' }],
      }).success,
    ).toBe(false)

    expect(
      chatRequestSchema.safeParse({
        messages: [{ content: 'a'.repeat(4001), role: 'user' }],
      }).success,
    ).toBe(false)
  })
})
