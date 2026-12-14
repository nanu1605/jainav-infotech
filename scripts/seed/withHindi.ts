import type { HiPatch } from './content'

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

export type WithHindiOptions = {
  /**
   * Localized fields inside rows and groups, as dotted paths without row indexes
   * ('secondaryLinks.url'). A copied English row or group leaves them out unless the patch sets
   * them, so Hindi has no value of its own and falls back to English. Without this, the Hindi
   * update would store a copy of the English value, which goes stale when English changes. List
   * only localized fields: leaving out a shared one would clear it in every language.
   */
  unset?: readonly string[]
}

/**
 * Builds the Hindi update for a just-created English document. Array and block rows are
 * matched by index and keep their English row (id, blockType, non-localized fields), because
 * Payload matches localized rows by id; rows without an id would replace the English ones.
 * At the top level only the patched fields are sent, so everything else keeps its value.
 */
export function withHindi(
  en: unknown,
  patch: HiPatch | HiPatch[] | string,
  { unset = [] }: WithHindiOptions = {},
): unknown {
  return merge(en, patch, '', new Set(unset), true)
}

function merge(
  en: unknown,
  patch: HiPatch | HiPatch[] | string,
  path: string,
  unset: ReadonlySet<string>,
  root = false,
): unknown {
  if (typeof patch === 'string') return patch
  if (Array.isArray(patch)) {
    const rows = Array.isArray(en) ? en : []
    return patch.map((row, i) => merge(rows[i], row, path, unset))
  }
  const at = (key: string) => (path ? `${path}.${key}` : key)
  const out: Record<string, unknown> =
    root || !isObject(en)
      ? {}
      : Object.fromEntries(Object.entries(en).filter(([key]) => !unset.has(at(key))))
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue
    out[key] = merge(isObject(en) ? en[key] : undefined, value, at(key), unset)
  }
  return out
}
