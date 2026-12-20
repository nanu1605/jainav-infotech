/**
 * What the outbound calls that retry (Turnstile in turnstile.ts, Resend in resend.ts) share: a few
 * percent of new connections to Cloudflare-fronted services can fail (docs/decisions.md, "Retries
 * for outbound calls").
 */

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** An answer's JSON, or undefined when it isn't JSON (an empty body, an edge error page). */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/**
 * Why a fetch failed, in a few words that are safe to log: the cause's code (undici's
 * `UND_ERR_CONNECT_TIMEOUT`, `UND_ERR_SOCKET`, `ECONNRESET`), the name of a timeout signal's
 * `TimeoutError`, else the first line of the message. Never a URL, header or body.
 */
export function shortReason(error: unknown): string {
  const failed = error as { code?: unknown; cause?: { code?: unknown } | null } | null
  const code = failed?.cause?.code ?? failed?.code
  if (typeof code === 'string' && code) return code
  if (!(error instanceof Error)) return 'unknown error'
  if (error.name !== 'Error' && error.name !== 'TypeError') return error.name
  return error.message.split('\n')[0].trim().slice(0, 100) || error.name
}
