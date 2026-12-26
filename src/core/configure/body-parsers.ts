import type { Express } from 'express'

import { json } from 'express'

const DEFAULT_JSON_LIMIT = '1mb'
const PROFILE_JSON_LIMIT = '3mb'

export function configureJsonBodyParsers(http: Express) {
  // Profile payloads may include an avatar data URL.
  http.use('/api/me/profile', json({ limit: PROFILE_JSON_LIMIT }))
  http.use(json({ limit: DEFAULT_JSON_LIMIT }))
}
