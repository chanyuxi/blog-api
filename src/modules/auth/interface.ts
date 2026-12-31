import type { AppConfig } from '@/core/config/env'
import type { VerifiedUser } from '@chanyuxi/blog-contracts/auth'
import type { ConfigService } from '@nestjs/config'
import type { Request } from 'express'

export type AuthConfig = ConfigService<AppConfig, true>

export interface AuthEmail {
  html?: string
  subject: string
  text: string
}

export interface SessionRequest extends Request {
  identity?: VerifiedUser
}
