---
'@chanyuxi/blog-api': minor
---

Verify new accounts with a six-digit email code before creating a session. Configure Resend SMTP in production and submit the code to `POST /api/auth/email-otp/verify-email`.
