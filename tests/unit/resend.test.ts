import { APIError, type Payload, type SendEmailOptions } from 'payload'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resendAdapter } from '@/lib/resend'

const API_KEY = 're_test_0123456789'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

type Answer = Response | Error | 'hang'
type Call = { url: string; method?: string; headers: Headers; body: string; signal?: AbortSignal }

/**
 * Stubs fetch with these answers, in order. 'hang' never answers: it rejects when the attempt's
 * signal aborts. Each call's headers and body are copied as they were sent.
 */
function stubFetch(...answers: Answer[]) {
  const calls: Call[] = []
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const signal = init.signal ?? undefined
    calls.push({
      url: String(input),
      method: init.method,
      headers: new Headers(init.headers),
      body: String(init.body),
      signal,
    })
    const answer = answers.shift()
    if (!answer) throw new Error('more fetch calls than answers')
    if (answer === 'hang') {
      return new Promise<Response>((_, reject) => {
        signal?.addEventListener('abort', () => reject(signal.reason))
      })
    }
    if (answer instanceof Error) throw answer
    return answer
  })
  return calls
}

/** undici's network failure: TypeError("fetch failed") with the code on its cause. */
const networkError = (code: string) =>
  new TypeError('fetch failed', { cause: Object.assign(new Error('socket'), { code }) })
const sent = () => Response.json({ id: 'email-1' })
const resendError = (status: number, name: string, message: string, headers?: HeadersInit) =>
  Response.json({ statusCode: status, name, message }, { status, headers })

const waits: number[] = []
function send(message: Partial<SendEmailOptions> = {}, attemptMs = 50) {
  const adapter = resendAdapter(
    {
      apiKey: API_KEY,
      defaultFromAddress: 'hello@send.example.test',
      defaultFromName: 'Jainav Infotech',
    },
    { attemptMs, sleep: async (ms) => void waits.push(ms) },
  )({ payload: {} as Payload })
  return adapter.sendEmail({
    to: 'buyer@example.com',
    subject: 'Your order',
    html: '<p>Thanks</p>',
    text: 'Thanks',
    ...message,
  })
}

const warnings = () => vi.mocked(console.warn).mock.calls.map((args) => args.join(' '))

describe('resendAdapter', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    waits.length = 0
  })

  it('maps the message as the official adapter does, with a Buffer as base64', async () => {
    const calls = stubFetch(sent())
    const answer = await send({
      replyTo: 'support@example.test',
      headers: { 'List-Unsubscribe': '<https://example.test/u>', 'X-Tags': ['a', 'b'] },
      attachments: [
        // What notify.ts sends: a base64 string, which goes as it is.
        { filename: 'invoice.pdf', content: 'JVBERi0xLjQ=', encoding: 'base64' },
        { filename: 'raw.bin', content: Buffer.from([0xff, 0x00, 0x82]) },
      ],
    })
    expect(answer).toEqual({ id: 'email-1' })
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://api.resend.com/emails')
    expect(calls[0].method).toBe('POST')
    expect(JSON.parse(calls[0].body)).toEqual({
      from: 'Jainav Infotech <hello@send.example.test>',
      subject: 'Your order',
      to: 'buyer@example.com',
      bcc: '',
      cc: '',
      reply_to: 'support@example.test',
      attachments: [
        { content: 'JVBERi0xLjQ=', filename: 'invoice.pdf' },
        { content: '/wCC', filename: 'raw.bin' },
      ],
      headers: { 'List-Unsubscribe': '<https://example.test/u>', 'X-Tags': 'a, b' },
      html: '<p>Thanks</p>',
      text: 'Thanks',
    })
    expect(calls[0].headers.get('authorization')).toBe(`Bearer ${API_KEY}`)
    expect(calls[0].headers.get('content-type')).toBe('application/json')
    expect(calls[0].headers.get('idempotency-key')).toMatch(UUID)
  })

  it('maps address objects, a header list and a given from', async () => {
    const calls = stubFetch(sent())
    await send({
      from: { name: 'Support', address: 'support@send.example.test' },
      to: [{ name: 'Asha', address: 'asha@example.com' }, 'ravi@example.com'],
      cc: { name: 'Owner', address: 'owner@example.com' },
      headers: [{ key: 'X-Entity-Ref-ID', value: '42' }],
    })
    expect(JSON.parse(calls[0].body)).toMatchObject({
      from: 'Support <support@send.example.test>',
      to: ['asha@example.com', 'ravi@example.com'],
      cc: ['owner@example.com'],
      headers: { 'X-Entity-Ref-ID': '42' },
      attachments: [],
    })
  })

  it('refuses an attachment without a filename before sending', async () => {
    const calls = stubFetch()
    await expect(send({ attachments: [{ content: 'JVBERi0=' }] })).rejects.toThrow(
      'Attachment is missing filename',
    )
    expect(calls).toHaveLength(0)
  })

  it('gives every email its own idempotency key', async () => {
    const calls = stubFetch(sent(), sent())
    await send()
    await send()
    expect(calls[1].headers.get('idempotency-key')).not.toBe(
      calls[0].headers.get('idempotency-key'),
    )
  })

  it('retries a network error with the same key and body', async () => {
    const calls = stubFetch(networkError('UND_ERR_CONNECT_TIMEOUT'), sent())
    await expect(send()).resolves.toEqual({ id: 'email-1' })
    expect(calls).toHaveLength(2)
    expect(calls[1].headers.get('idempotency-key')).toBe(calls[0].headers.get('idempotency-key'))
    expect(calls[1].body).toBe(calls[0].body)
    expect(waits).toHaveLength(1)
    expect(waits[0]).toBeGreaterThanOrEqual(1000)
    expect(waits[0]).toBeLessThanOrEqual(1200)
    expect(warnings()).toEqual([expect.stringContaining('attempt 1')])
    expect(warnings()[0]).toContain('UND_ERR_CONNECT_TIMEOUT')
    for (const hidden of [API_KEY, 'buyer@example.com', 'Your order', 'Thanks']) {
      expect(warnings()[0]).not.toContain(hidden)
    }
  })

  it('retries a 503', async () => {
    const calls = stubFetch(resendError(503, 'service_unavailable', 'Try again later'), sent())
    await expect(send()).resolves.toEqual({ id: 'email-1' })
    expect(calls).toHaveLength(2)
    expect(waits[0]).toBeGreaterThanOrEqual(1000)
    expect(waits[0]).toBeLessThanOrEqual(1200)
    expect(warnings()).toEqual([expect.stringContaining('503')])
  })

  it('waits as long as a 429 asks when that is at most 10 s', async () => {
    const limited = resendError(429, 'rate_limit_exceeded', 'Too many requests', {
      'retry-after': '1',
    })
    const calls = stubFetch(limited, sent())
    await expect(send()).resolves.toEqual({ id: 'email-1' })
    expect(calls).toHaveLength(2)
    expect(waits).toEqual([1000])
  })

  it('backs off as usual on a 429 without retry-after', async () => {
    const calls = stubFetch(resendError(429, 'rate_limit_exceeded', 'Too many requests'), sent())
    await expect(send()).resolves.toEqual({ id: 'email-1' })
    expect(calls).toHaveLength(2)
    expect(waits).toHaveLength(1)
    expect(waits[0]).toBeGreaterThanOrEqual(1000)
    expect(waits[0]).toBeLessThanOrEqual(1200)
  })

  it.each([
    [
      'a longer retry-after',
      () => resendError(429, 'rate_limit_exceeded', 'Too many requests', { 'retry-after': '60' }),
      'Error sending email: 429 rate_limit_exceeded - Too many requests',
    ],
    [
      'a spent daily quota',
      () => resendError(429, 'daily_quota_exceeded', 'You have reached your daily quota.'),
      'Error sending email: 429 daily_quota_exceeded - You have reached your daily quota.',
    ],
    [
      'a spent monthly quota',
      () => resendError(429, 'monthly_quota_exceeded', 'You have reached your monthly quota.'),
      'Error sending email: 429 monthly_quota_exceeded - You have reached your monthly quota.',
    ],
  ])('fails at once on a 429 with %s', async (_label, answer, message) => {
    const calls = stubFetch(answer())
    await expect(send()).rejects.toThrow(message)
    expect(calls).toHaveLength(1)
    expect(waits).toEqual([])
  })

  it.each([
    ['the same request still running', 'concurrent_idempotent_requests'],
    ['a short lock', 'resource_locked'],
  ])('retries a 409 for %s', async (_label, name) => {
    const calls = stubFetch(resendError(409, name, 'Try again.'), sent())
    await expect(send()).resolves.toEqual({ id: 'email-1' })
    expect(calls).toHaveLength(2)
    expect(waits).toHaveLength(1)
    expect(waits[0]).toBeGreaterThanOrEqual(1000)
    expect(waits[0]).toBeLessThanOrEqual(1200)
  })

  it('reads the error name when another field has an odd type', async () => {
    const odd = Response.json(
      { statusCode: 409, name: 'concurrent_idempotent_requests', message: null },
      { status: 409 },
    )
    const calls = stubFetch(odd, sent())
    await expect(send()).resolves.toEqual({ id: 'email-1' })
    expect(calls).toHaveLength(2)
  })

  it.each([
    [400, 'validation_error'],
    [401, 'missing_api_key'],
    [403, 'invalid_api_key'],
    [404, 'not_found'],
  ])('fails at once on a %i', async (status, name) => {
    const calls = stubFetch(resendError(status, name, 'No.'))
    await expect(send()).rejects.toThrow(`Error sending email: ${status} ${name} - No.`)
    expect(calls).toHaveLength(1)
    expect(waits).toEqual([])
  })

  it('fails at once on a 409 for another body under the same key', async () => {
    const calls = stubFetch(
      resendError(409, 'invalid_idempotent_request', 'Same key with a different payload.'),
    )
    await expect(send()).rejects.toThrow(
      'Error sending email: 409 invalid_idempotent_request - Same key with a different payload.',
    )
    expect(calls).toHaveLength(1)
    expect(waits).toEqual([])
  })

  it('fails at once on a 422 with the official message and status', async () => {
    const calls = stubFetch(resendError(422, 'validation_error', 'Invalid `to` field.'))
    const error = await send().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(APIError)
    expect(error).toMatchObject({
      message: 'Error sending email: 422 validation_error - Invalid `to` field.',
      status: 422,
    })
    expect(calls).toHaveLength(1)
  })

  it('puts a non-JSON answer in the message, as the official adapter does', async () => {
    stubFetch(new Response('Origin is disallowed', { status: 403 }))
    await expect(send()).rejects.toThrow('Error sending email: 403 - Origin is disallowed')
  })

  it('gives up after 3 attempts and names the reason', async () => {
    const calls = stubFetch(
      networkError('ECONNRESET'),
      networkError('ECONNRESET'),
      networkError('ECONNRESET'),
    )
    await expect(send()).rejects.toThrow('Error sending email: ECONNRESET after 3 attempts')
    expect(calls).toHaveLength(3)
    expect(waits).toHaveLength(2)
    expect(waits[0]).toBeGreaterThanOrEqual(1000)
    expect(waits[0]).toBeLessThanOrEqual(1200)
    expect(waits[1]).toBeGreaterThanOrEqual(3000)
    expect(waits[1]).toBeLessThanOrEqual(3600)
    expect(warnings()).toHaveLength(2)
  })

  it('throws the last answer after 3 failed answers', async () => {
    const calls = stubFetch(
      resendError(500, 'application_error', 'Unexpected error.'),
      resendError(500, 'application_error', 'Unexpected error.'),
      resendError(503, 'service_unavailable', 'Down for maintenance.'),
    )
    await expect(send()).rejects.toThrow(
      'Error sending email: 503 service_unavailable - Down for maintenance.',
    )
    expect(calls).toHaveLength(3)
  })

  it('aborts an attempt that never answers and retries it', async () => {
    const calls = stubFetch('hang', sent())
    await expect(send({}, 30)).resolves.toEqual({ id: 'email-1' })
    expect(calls).toHaveLength(2)
    expect(calls[0].signal?.aborted).toBe(true)
    expect(warnings()).toEqual([expect.stringContaining('TimeoutError')])
  })
})
