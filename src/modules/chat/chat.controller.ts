import type { ChatRequest } from '@chanyuxi/blog-contracts/chat'
import type { Response as ExpressResponse } from 'express'

import { ChatErrorCode, chatRequestSchema } from '@chanyuxi/blog-contracts/chat'
import { Body, Controller, HttpCode, Inject, Logger, Post, Res } from '@nestjs/common'

import { HttpError, validate } from '@/core/http'
import { PerMinute, Public, SkipEnvelope } from '@/core/metadata'

import { ChatService, ChatUnavailableError } from './chat.service'

@Controller('chat')
export class ChatController {
  private readonly logger = new Logger(ChatController.name)

  constructor(@Inject(ChatService) private readonly chat: ChatService) {}

  @HttpCode(200)
  @PerMinute(6)
  @Post()
  @Public()
  @SkipEnvelope()
  async stream(
    @Body(validate(chatRequestSchema, ChatErrorCode.InvalidRequest))
    body: ChatRequest,
    @Res({ passthrough: true }) res: ExpressResponse,
  ) {
    const controller = new AbortController()

    res.once('close', () => controller.abort())

    try {
      const stream = await this.chat.streamChat(
        body.messages,
        controller.signal,
      )

      return new Response(stream, {
        headers: {
          'Cache-Control': 'no-store, no-transform',
          'Content-Type': 'application/x-ndjson; charset=utf-8',
          'X-Accel-Buffering': 'no',
        },
      })
    }
    catch (error) {
      if (error instanceof ChatUnavailableError) {
        throw new HttpError(
          503,
          ChatErrorCode.Unavailable,
          'AI Chat is currently unavailable',
        )
      }

      this.logger.error(
        'AI chat request failed',
        error instanceof Error ? error.stack : undefined,
      )

      throw new HttpError(
        502,
        ChatErrorCode.UpstreamFailed,
        'AI request failed',
      )
    }
  }
}
