import 'server-only'

import { randomUUID } from 'node:crypto'

import { APIError, type EmailAdapter, type SendEmailOptions } from 'payload'
import { z } from 'zod'

import { parseJson, shortReason, sleep } from '@/lib/retry'

const ENDPOINT = 'https://api.resend.com/emails'
const ATTEMPTS = 3
/** The waits before the second and the third attempt, each made up to 20% longer at random. */
const BACKOFF_MS = [1000, 3000] as const
const JITTER = 0.2
/** The longest wait a 429's `retry-after` may ask for and still be retried. */
const MAX_RETRY_AFTER_S = 10

export type ResendAdapterArgs = {
  apiKey: string
  defaultFromAddress: string
  defaultFromName: string
}

/** For tests: a shorter attempt limit, and waits recorded instead of slept. */
export type ResendTimings = {
  /** Each attempt's limit, reading the answer included. */
  attemptMs: number
  sleep: (ms: number) => Promise<void>
}

const TIMINGS: ResendTimings = { attemptMs: 10_000, sleep }

/** A sent email's answer, returned whole as the official adapter does. */
const sentSchema = z.looseObject({ id: z.string() })
/** Resend's error answer, each field read on its own: one odd field mustn't hide the name. */
const errorSchema = z.object({
  statusCode: z.number().optional().catch(undefined),
  name: z.string().optional().catch(undefined),
  message: z.string().optional().catch(undefined),
})

/**
 * Email adapter for Resend's REST API: the message mapping, answer and errors of
 * `@payloadcms/email-resend` 3.94.2, plus a timeout, retries and an idempotency key, which that
 * adapter has no option for (docs/decisions.md, "Retries for outbound calls"). One difference: a
 * Buffer attachment goes as base64, where the official adapter would JSON-encode it as a list of
 * numbers. payload.config.ts loads it at the first send.
 */
export function resendAdapter(
  args: ResendAdapterArgs,
  timings: Partial<ResendTimings> = {},
): EmailAdapter<z.infer<typeof sentSchema>> {
  const { apiKey, defaultFromAddress, defaultFromName } = args
  const { attemptMs, sleep: wait } = { ...TIMINGS, ...timings }
  return () => ({
    name: 'resend-rest',
    defaultFromAddress,
    defaultFromName,
    sendEmail: async (message) => {
      // The same body and key on every attempt: for 24 hours Resend answers a repeat with the
      // first answer instead of sending again, so a retry after a lost answer sends nothing twice.
      const body = JSON.stringify(toResendEmail(message, defaultFromAddress, defaultFromName))
      const headers = {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
      }
      for (let attempt = 1; ; attempt++) {
        let res: Response
        let rawBody: string
        try {
          const signal = AbortSignal.timeout(attemptMs)
          res = await fetch(ENDPOINT, { method: 'POST', headers, body, signal })
          // Text first, so a non-JSON answer (an edge error page, an empty body) keeps its reason.
          rawBody = await res.text()
        } catch (error) {
          const reason = shortReason(error)
          if (attempt === ATTEMPTS) {
            throw new APIError(`Error sending email: ${reason} after ${attempt} attempts`)
          }
          console.warn(`Resend: attempt ${attempt} of ${ATTEMPTS} failed (${reason}), retrying`)
          await wait(backoff(attempt))
          continue
        }
        const data = parseJson(rawBody)
        const sent = sentSchema.safeParse(data)
        if (res.ok && sent.success) return sent.data
        const delay = attempt < ATTEMPTS ? retryDelay(res, data, attempt) : undefined
        if (delay === undefined) throw failure(res.status, rawBody, data)
        console.warn(`Resend: attempt ${attempt} of ${ATTEMPTS} failed (${res.status}), retrying`)
        await wait(delay)
      }
    },
  })
}

const backoff = (attempt: number) =>
  Math.round(BACKOFF_MS[attempt - 1] * (1 + Math.random() * JITTER))

/** How long to wait before trying again after this answer; undefined when that can't help. */
function retryDelay(res: Response, data: unknown, attempt: number): number | undefined {
  const name = errorSchema.safeParse(data).data?.name
  if (res.status >= 500) return backoff(attempt)
  if (res.status === 409) {
    // Another attempt with this key still running, or a short lock. A different body under the
    // same key (invalid_idempotent_request) never succeeds.
    const later = name === 'concurrent_idempotent_requests' || name === 'resource_locked'
    return later ? backoff(attempt) : undefined
  }
  if (res.status !== 429 || name === 'daily_quota_exceeded' || name === 'monthly_quota_exceeded') {
    return undefined
  }
  // The rate limit: wait as long as Resend asks, up to 10 s; without a number of seconds, back off.
  const seconds = Number(res.headers.get('retry-after')?.trim() || NaN)
  if (Number.isNaN(seconds) || seconds < 0) return backoff(attempt)
  return seconds <= MAX_RETRY_AFTER_S ? seconds * 1000 : undefined
}

/** The official adapter's error: Resend's status, name and message, else the raw answer. */
function failure(status: number, rawBody: string, data: unknown) {
  const parsed = errorSchema.safeParse(data).data
  // As there, the answer's fields count only when it has a statusCode.
  const error = parsed?.statusCode === undefined ? undefined : parsed
  const statusCode = error?.statusCode || status || 500
  let message = `Error sending email: ${statusCode}`
  if (error?.name && error.message) message += ` ${error.name} - ${error.message}`
  else if (rawBody) message += ` - ${rawBody}`
  return new APIError(message, statusCode)
}

// Payload types messages with nodemailer's types, which aren't installed, so most fields are
// `any`. These are the shapes nodemailer documents, as far as the official adapter reads them.
type Address = string | { name?: string; address: string }
type Attachment = { filename?: string | false; content?: unknown; path?: string | { href: string } }
type MessageHeaders =
  | { key: string; value: string }[]
  | Record<string, string | string[] | { prepared: boolean; value: string }>
type Message = {
  from?: Address
  to?: Address | Address[]
  cc?: Address | Address[]
  bcc?: Address | Address[]
  replyTo?: Address | Address[]
  subject?: string
  html?: { toString(): string }
  text?: { toString(): string }
  attachments?: Attachment[]
  headers?: MessageHeaders
}

function toResendEmail(
  message: SendEmailOptions,
  defaultFromAddress: string,
  defaultFromName: string,
) {
  const m = message as Message
  return {
    from: mapFromAddress(m.from, defaultFromName, defaultFromAddress),
    subject: m.subject ?? '',
    to: mapAddresses(m.to),
    bcc: mapAddresses(m.bcc),
    cc: mapAddresses(m.cc),
    reply_to: mapAddresses(m.replyTo),
    attachments: mapAttachments(m.attachments),
    headers: mapHeaders(m.headers),
    html: m.html?.toString() || '',
    text: m.text?.toString() || '',
  }
}

function mapFromAddress(
  address: Address | undefined,
  defaultFromName: string,
  defaultFromAddress: string,
) {
  if (!address) return `${defaultFromName} <${defaultFromAddress}>`
  if (typeof address === 'string') return address
  return `${address.name} <${address.address}>`
}

function mapAddresses(addresses: Address | Address[] | undefined): string | string[] {
  if (!addresses) return ''
  if (typeof addresses === 'string') return addresses
  if (Array.isArray(addresses)) {
    return addresses.map((address) => (typeof address === 'string' ? address : address.address))
  }
  return [addresses.address]
}

function mapAttachments(attachments: Attachment[] | undefined) {
  if (!attachments) return []
  return attachments.map((attachment) => {
    if (!attachment.filename) throw new APIError('Attachment is missing filename', 400)
    if (!attachment.content && !attachment.path) {
      throw new APIError('Attachment is missing both content and path', 400)
    }
    // With both, content wins and path is ignored.
    if (attachment.path && !attachment.content) {
      const path = typeof attachment.path === 'string' ? attachment.path : attachment.path.href
      return { filename: attachment.filename, path }
    }
    if (typeof attachment.content === 'string') {
      return { content: attachment.content, filename: attachment.filename }
    }
    if (attachment.content instanceof Buffer) {
      return { content: attachment.content.toString('base64'), filename: attachment.filename }
    }
    throw new APIError('Attachment content must be a string or a buffer', 400)
  })
}

function mapHeaders(headers: MessageHeaders | undefined): Record<string, string> | undefined {
  if (!headers) return undefined
  if (Array.isArray(headers)) {
    return Object.fromEntries(headers.map(({ key, value }) => [key, value]))
  }
  return Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [
      key,
      typeof value === 'string' ? value : Array.isArray(value) ? value.join(', ') : value.value,
    ]),
  )
}
