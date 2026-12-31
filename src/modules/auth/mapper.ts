import type { AuthEmail } from './interface'

export const VERIFICATION_MINUTES = 5

export function toPasswordResetEmail(url: string): AuthEmail {
  const subject = 'Reset your password'

  return { subject, text: `${subject}\n\n${url}` }
}

export function toVerificationEmail(otp: string): AuthEmail {
  const subject = 'Verify your email'
  const instruction = 'Enter this code to finish creating your account.'
  const expiry = `This code expires in ${VERIFICATION_MINUTES} minutes.`
  const notice = 'If you didn’t request this code, you can ignore this email.'

  return {
    html: `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#fff;color:#292524;font:16px/1.5 Arial,sans-serif">
    <main style="max-width:440px;margin:auto;padding:40px 24px">
      <h1 style="margin:0 0 12px;font-size:24px">${subject}</h1>
      <p style="margin:0">${instruction}</p>
      <p style="margin:24px 0;font:600 32px/1.4 monospace;letter-spacing:6px">${otp}</p>
      <p style="margin:0">${expiry}</p>
      <p style="margin:24px 0 0;color:#68635e;font-size:14px">${notice}</p>
    </main>
  </body>
</html>`,
    subject,
    text: `${instruction}\n\n${otp}\n\n${expiry}\n\n${notice}`,
  }
}
