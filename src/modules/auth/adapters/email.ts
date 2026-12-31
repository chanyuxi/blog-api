import type { AuthConfig, AuthEmail } from '../interface'

import { Logger } from '@nestjs/common'
import { createTransport } from 'nodemailer'

export function createEmailSender(config: AuthConfig) {
  const environment = config.get('NODE_ENV', { infer: true })

  if (environment !== 'production') {
    return async (to: string, message: AuthEmail) => {
      if (environment === 'development') {
        Logger.log(`${message.subject} for ${to}\n${message.text}`, 'AuthEmail')
      }
    }
  }

  const from = config.getOrThrow('SMTP_FROM', { infer: true })
  const mail = createTransport({
    auth: {
      pass: config.getOrThrow('SMTP_PASSWORD', { infer: true }),
      user: config.getOrThrow('SMTP_USER', { infer: true }),
    },
    connectionTimeout: 10000,
    host: config.getOrThrow('SMTP_HOST', { infer: true }),
    port: config.getOrThrow('SMTP_PORT', { infer: true }),
    requireTLS: true,
    secure: config.getOrThrow('SMTP_SECURE', { infer: true }),
    socketTimeout: 15000,
  })

  return async (to: string, message: AuthEmail) => {
    await mail.sendMail({ from, to, ...message })
  }
}
