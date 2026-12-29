import type { Request, RequestHandler } from 'express'

import { randomUUID } from 'node:crypto'

export type IdentifiedRequest = { id: string } & Request

export const requestContext: RequestHandler = (req, res, next) => {
  const id = randomUUID()

  Object.assign(req, { id })
  req.headers['x-client-ip'] = req.ip ?? req.socket.remoteAddress

  res.setHeader('X-Request-Id', id)
  res.setHeader('Cache-Control', 'no-store')

  next()
}
