import * as lucide from 'lucide-react'
import { icons, type LucideIcon } from 'lucide-react'

// Lucide icons by the kebab-case name editors type in the CMS ("shield-check").
//
// `icons` holds each icon under its current name only. When Lucide renames an icon it keeps the
// old name as a deprecated alias export (1.85.0: link-2 became link-horizontal, bike became
// person-cycling), so a name saved before a rename is looked up among the package's exports too.
// An export counts only if it is one of the `icons` components, which leaves out Icon,
// createLucideIcon, LucideProvider and the like; the FooIcon and LucideFoo spellings of each icon
// are not names editors type. Server code only: this pulls in every icon.

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const pascal = (name: string) =>
  name.replace(/(^|[-_ ]+)([a-z0-9])/gi, (_, __, c: string) => c.toUpperCase())

const current = icons as Readonly<Record<string, LucideIcon>>
const glyphs = new Set<unknown>(Object.values(current))

const renamed: Readonly<Record<string, LucideIcon>> = Object.fromEntries(
  Object.entries(lucide as unknown as Record<string, unknown>).filter(
    (entry): entry is [string, LucideIcon] =>
      !Object.hasOwn(current, entry[0]) &&
      !entry[0].endsWith('Icon') &&
      !entry[0].startsWith('Lucide') &&
      glyphs.has(entry[1]),
  ),
)

/** Every icon by PascalCase name, current and old names alike. Index it with `lucideKey`. */
export const lucideGlyphs: Readonly<Record<string, LucideIcon>> = { ...renamed, ...current }

/** The `lucideGlyphs` key for a CMS name. Forgives spaces, underscores and capitals, as before. */
export function lucideKey(name: string | null | undefined): string | undefined {
  const trimmed = name?.trim()
  const key = trimmed ? pascal(trimmed) : undefined
  return key && Object.hasOwn(lucideGlyphs, key) ? key : undefined
}

/** The icon for a CMS name, if any. */
export function lucideIcon(name: string | null | undefined): LucideIcon | undefined {
  const key = lucideKey(name)
  return key ? lucideGlyphs[key] : undefined
}

/**
 * Whether a lowercase kebab-case name finds a Lucide icon under its `current` component name or
 * under the old name of a `renamed` one (it still renders), or is `unknown`. Names are matched the
 * way Lucide turns them into component names, so a hyphen before a digit may be left out:
 * "gamepad2" finds gamepad-2 and draws the same icon.
 */
export function lucideNameStatus(name: string): 'current' | 'renamed' | 'unknown' {
  if (!KEBAB.test(name)) return 'unknown'
  const key = pascal(name)
  if (Object.hasOwn(current, key)) return 'current'
  return Object.hasOwn(renamed, key) ? 'renamed' : 'unknown'
}
