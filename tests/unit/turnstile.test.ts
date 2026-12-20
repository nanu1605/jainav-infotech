import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { verifyTurnstile, verifyTurnstileWith, type TurnstileTimings } from '@/lib/turnstile'

const TEST_SECRET = '1x0000000000000000000000000000000AA'
const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX'
const IP = '203.0.113.7'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const fast: TurnstileTimings = { budgetMs: 1000, attemptMs: 200, minLeftMs: 50, backoffMs: [5, 10] }

type Answer = Response | Error | 'hang'
type Call = { url: string; body: URLSearchParams }

/**
 * Stubs fetch with these answers, in order. 'hang' never answers: it rejects when the attempt's
 * signal aborts. Each call's form body is copied as it was sent.
 */
function stubFetch(...answers: Answer[]) {
  const calls: Call[] = []
  const fetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ url: String(input), body: new URLSearchParams(init.body as URLSearchParams) })
    const answer = answers.shift()
    if (!answer) throw new Error('more fetch calls than answers')
    if (answer === 'hang') {
      const signal = init.signal
      return new Promise<Response>((_, reject) => {
        signal?.addEventListener('abort', () => reject(signal.reason))
      })
    }
    if (answer instanceof Error) throw answer
    return answer
  })
  vi.stubGlobal('fetch', fetch)
  return { calls, fetch }
}

/** undici's network failure: TypeError("fetch failed") with the code on its cause. */
const networkError = (code: string) =>
  new TypeError('fetch failed', { cause: Object.assign(new Error('socket'), { code }) })
const verdict = (success: boolean, codes: string[] = []) =>
  Response.json({ success, 'error-codes': codes, hostname: 'example.test' })

/** Everything logged, to check that no token, secret or IP is in it. */
const logged = () =>
  JSON.stringify([vi.mocked(console.warn).mock.calls, vi.mocked(console.error).mock.calls])

describe('verifyTurnstile', () => {
  beforeEach(() => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', '')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('passes a token siteverify accepts, sending the secret, token, IP and a key', async () => {
    const { calls } = stubFetch(verdict(true))
    await expect(verifyTurnstile(TOKEN, IP)).resolves.toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify')
    expect(calls[0].body.get('secret')).toBe(TEST_SECRET)
    expect(calls[0].body.get('response')).toBe(TOKEN)
    expect(calls[0].body.get('remoteip')).toBe(IP)
    expect(calls[0].body.get('idempotency_key')).toMatch(UUID)
  })

  it('sends TURNSTILE_SECRET_KEY when it is set, and no remoteip for an unknown IP', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret-from-env')
    const { calls } = stubFetch(verdict(true))
    await expect(verifyTurnstile(TOKEN, 'unknown')).resolves.toBe(true)
    expect(calls[0].body.get('secret')).toBe('secret-from-env')
    expect(calls[0].body.get('response')).toBe(TOKEN)
    expect(calls[0].body.has('remoteip')).toBe(false)
  })

  it('refuses a token siteverify rejects, without asking again', async () => {
    const { calls } = stubFetch(verdict(false, ['invalid-input-response']))
    await expect(verifyTurnstileWith(TOKEN, IP, fast)).resolves.toBe(false)
    expect(calls).toHaveLength(1)
    expect(console.warn).not.toHaveBeenCalled()
    expect(console.error).not.toHaveBeenCalled()
  })

  it('asks again after internal-error', async () => {
    const { calls } = stubFetch(verdict(false, ['internal-error']), verdict(true))
    await expect(verifyTurnstileWith(TOKEN, IP, fast)).resolves.toBe(true)
    expect(calls).toHaveLength(2)
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('internal-error'))
  })

  it('asks again after a network error, with the same idempotency key', async () => {
    const { calls } = stubFetch(networkError('UND_ERR_CONNECT_TIMEOUT'), verdict(true))
    await expect(verifyTurnstileWith(TOKEN, IP, fast)).resolves.toBe(true)
    expect(calls).toHaveLength(2)
    expect(calls[0].body.get('idempotency_key')).toMatch(UUID)
    expect(calls[1].body.get('idempotency_key')).toBe(calls[0].body.get('idempotency_key'))
    expect(calls[1].body.get('response')).toBe(TOKEN)
    expect(console.warn).toHaveBeenCalledTimes(1)
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('attempt 1'))
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('UND_ERR_CONNECT_TIMEOUT'))
    for (const hidden of [TOKEN, TEST_SECRET, IP]) expect(logged()).not.toContain(hidden)
  })

  it('asks again after a 5xx and after an answer that is not JSON', async () => {
    const { calls } = stubFetch(
      new Response('<html>Bad gateway</html>', { status: 502 }),
      new Response('<html>Please wait</html>', { status: 200 }),
      verdict(true),
    )
    await expect(verifyTurnstileWith(TOKEN, IP, fast)).resolves.toBe(true)
    expect(calls).toHaveLength(3)
  })

  it("asks again after JSON that isn't a siteverify answer", async () => {
    const { calls } = stubFetch(Response.json({}), Response.json({ success: 'yes' }), verdict(true))
    await expect(verifyTurnstileWith(TOKEN, IP, fast)).resolves.toBe(true)
    expect(calls).toHaveLength(3)
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('not a siteverify answer'))
  })

  it('starts no attempt that would have less than minLeftMs after the wait', async () => {
    const tight: TurnstileTimings = {
      budgetMs: 100,
      attemptMs: 50,
      minLeftMs: 90,
      backoffMs: [20, 20],
    }
    const { calls } = stubFetch(networkError('ECONNRESET'), verdict(true))
    await expect(verifyTurnstileWith(TOKEN, IP, tight)).resolves.toBe(false)
    expect(calls).toHaveLength(1)
    expect(console.warn).not.toHaveBeenCalled()
    expect(console.error).toHaveBeenCalledWith(
      'Turnstile verification failed:',
      'ECONNRESET after 1 attempt',
    )
  })

  it('fails closed when every attempt fails, within the budget', async () => {
    const { calls } = stubFetch(
      networkError('ECONNRESET'),
      networkError('ECONNRESET'),
      networkError('ECONNRESET'),
    )
    const started = performance.now()
    await expect(verifyTurnstileWith(TOKEN, IP, fast)).resolves.toBe(false)
    expect(performance.now() - started).toBeLessThan(fast.budgetMs)
    expect(calls).toHaveLength(3)
    expect(console.warn).toHaveBeenCalledTimes(2)
    expect(console.error).toHaveBeenCalledTimes(1)
    expect(console.error).toHaveBeenCalledWith(
      'Turnstile verification failed:',
      'ECONNRESET after 3 attempts',
    )
    for (const hidden of [TOKEN, TEST_SECRET, IP]) expect(logged()).not.toContain(hidden)
  })

  it('cuts an attempt short to stay within the budget', async () => {
    // A fake clock, so the test checks each attempt's limit rather than how long it ran.
    // AbortSignal.timeout runs on Node's own timers, which the fake clock doesn't reach: here it
    // runs on the fake setTimeout.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
    const limits = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const controller = new AbortController()
      const timeout = new DOMException('The operation was aborted due to timeout', 'TimeoutError')
      setTimeout(() => controller.abort(timeout), ms)
      return controller.signal
    })
    const timings: TurnstileTimings = {
      budgetMs: 600,
      attemptMs: 350,
      minLeftMs: 50,
      backoffMs: [5, 5],
    }
    const { calls } = stubFetch('hang', 'hang', 'hang')
    const verdict = verifyTurnstileWith(TOKEN, IP, timings)
    await vi.runAllTimersAsync()
    await expect(verdict).resolves.toBe(false)
    // The first attempt gets its 350 ms; after the 5 ms wait, the second gets the 245 ms left.
    // Then less than 50 ms is left, so there is no third.
    expect(limits.mock.calls.map(([ms]) => ms)).toEqual([350, 245])
    expect(calls).toHaveLength(2)
    expect(console.error).toHaveBeenCalledWith(
      'Turnstile verification failed:',
      'TimeoutError after 2 attempts',
    )
  })

  it('fails closed without asking when production has no secret', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    const { fetch } = stubFetch()
    await expect(verifyTurnstile(TOKEN, IP)).resolves.toBe(false)
    expect(fetch).not.toHaveBeenCalled()
    expect(console.error).toHaveBeenCalledWith(
      'TURNSTILE_SECRET_KEY is not set: every form submission is rejected.',
    )
  })

  it('refuses an empty token without asking', async () => {
    const { fetch } = stubFetch()
    await expect(verifyTurnstile('', IP)).resolves.toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })
})
