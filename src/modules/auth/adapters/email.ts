import type { AppConfig } from '@/core/config/env'
import type { ConfigService } from '@nestjs/config'

import { createTransport } from 'nodemailer'

export interface AuthEmail {
  url: string
  user: { email: string }
}

type AuthConfig = ConfigService<AppConfig, true>

export function createEmailSender(config: AuthConfig) {
  const host = config.get('SMTP_HOST', { infer: true })

  if (host === undefined) {
    return undefined
  }

  const mail = createTransport({
    auth: {
      pass: config.get('SMTP_PASSWORD', { infer: true }),
      user: config.get('SMTP_USER', { infer: true }),
    },
    connectionTimeout: 10000,
    host,
    port: config.get('SMTP_PORT', { infer: true }),

    requireTLS: true,

    secure: config.get('SMTP_SECURE', { infer: true }),
    socketTimeout: 15000,
  })

  return (subject: string) =>
    async ({ url, user }: AuthEmail) => {
      await mail.sendMail({
        from: config.get<string>('SMTP_FROM'),
        subject,
        text: `${subject}\n\n${url}`,
        to: user.email,
      })
    }
}
