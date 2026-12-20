import 'server-only'

import { randomUUID } from 'node:crypto'

import { z } from 'zod'

import { parseJson, shortReason, sleep } from '@/lib/retry'

// Cloudflare's documented always-pass test secret (pairs with the widget's test site key).
const TEST_SECRET = '1x0000000000000000000000000000000AA'
const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const ATTEMPTS = 3

/** siteverify's answer, read leniently: hostname, action and the other fields are dropped. */
const answerSchema = z.object({
  success: z.boolean(),
  'error-codes': z.array(z.string()).optional(),
})

export type TurnstileTimings = {
  /** Every attempt and wait together: a visitor waits for the answer. */
  budgetMs: number
  /** One attempt's limit, reading the answer included. */
  attemptMs: number
  /** No attempt starts with less than this left of the budget. */
  minLeftMs: number
  /** The waits before the second and the third attempt. */
  backoffMs: readonly [number, number]
}

const TIMINGS: TurnstileTimings = {
  budgetMs: 8000,
  attemptMs: 3000,
  minLeftMs: 500,
  backoffMs: [250, 500],
}

/**
 * Server-side Turnstile check (spec §13). Fails closed: no secret or no answer means no. A failed
 * connection, a 5xx, an answer that isn't siteverify's JSON or `internal-error` means asking
 * again, up to 3 attempts within 8 s (docs/decisions.md, "Retries for outbound calls"); any other
 * `success: false` is final.
 */
export function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  return verifyTurnstileWith(token, ip, TIMINGS)
}

/** verifyTurnstile with other timings, for tests. */
export async function verifyTurnstileWith(
  token: string,
  ip: string,
  timings: TurnstileTimings,
): Promise<boolean> {
  const secret =
    process.env.TURNSTILE_SECRET_KEY || (process.env.NODE_ENV === 'production' ? '' : TEST_SECRET)
  if (!secret) {
    console.error('TURNSTILE_SECRET_KEY is not set: every form submission is rejected.')
    return false
  }
  if (!token) return false
  // One key for every attempt: siteverify answers a repeat with the first answer, where the token
  // alone (single use) would come back as timeout-or-duplicate.
  const body = new URLSearchParams({ secret, response: token, idempotency_key: randomUUID() })
  if (ip !== 'unknown') body.set('remoteip', ip)
  const deadline = performance.now() + timings.budgetMs
  for (let attempt = 1; ; attempt++) {
    // Whole milliseconds: AbortSignal.timeout throws on a fraction.
    const ms = Math.floor(Math.min(timings.attemptMs, deadline - performance.now()))
    const answer = await ask(body, Math.max(0, ms))
    if (typeof answer === 'boolean') return answer
    // Another attempt only when enough of the budget is left for it after the wait.
    const wait = timings.backoffMs[attempt - 1]
    if (attempt === ATTEMPTS || deadline - performance.now() - wait < timings.minLeftMs) {
      const tries = attempt === 1 ? '1 attempt' : `${attempt} attempts`
      console.error('Turnstile verification failed:', `${answer.retry} after ${tries}`)
      return false
    }
    console.warn(`Turnstile: attempt ${attempt} of ${ATTEMPTS} failed (${answer.retry}), retrying`)
    await sleep(wait)
  }
}

/** One siteverify call: Cloudflare's verdict, or why it is worth asking again. */
async function ask(body: URLSearchParams, ms: number): Promise<boolean | { retry: string }> {
  let res: Response
  let text: string
  try {
    res = await fetch(SITEVERIFY, { method: 'POST', body, signal: AbortSignal.timeout(ms) })
    text = await res.text()
  } catch (error) {
    return { retry: shortReason(error) }
  }
  if (res.status >= 500) return { retry: `status ${res.status}` }
  const parsed = answerSchema.safeParse(parseJson(text))
  if (!parsed.success) return { retry: `status ${res.status}, not a siteverify answer` }
  if (parsed.data.success) return true
  return parsed.data['error-codes']?.includes('internal-error')
    ? { retry: 'internal-error' }
    : false
}
