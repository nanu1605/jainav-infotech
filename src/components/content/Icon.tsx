import { cn } from '@/lib/cn'
import { lucideGlyphs, lucideKey } from '@/lib/lucideIcon'

// Unknown names already logged, so each shows once per server process (and the set stays small).
const reported = new Set<string>()

/**
 * Lucide icon by the kebab-case name editors type ("shield-check"), including the old names of
 * renamed icons. Server only: the full icon map stays out of the client bundle. Unknown names
 * render nothing and log a warning.
 */
export function Icon({ name, className }: { name?: string | null; className?: string }) {
  const key = lucideKey(name)
  const Glyph = key ? lucideGlyphs[key] : undefined
  if (Glyph) return <Glyph aria-hidden className={cn('size-6', className)} />
  const unknown = name?.trim()
  if (unknown && !reported.has(unknown) && reported.size < 100) {
    reported.add(unknown)
    console.warn(
      `icon: no Lucide icon is named ${JSON.stringify(unknown.slice(0, 60))}, so none is shown`,
    )
  }
  return null
}
