import { icons } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'

import { Icon } from '@/components/content/Icon'
import { lucideIcon, lucideNameStatus } from '@/lib/lucideIcon'

import { pages, products, services } from '../../scripts/seed/content'

describe('lucideIcon', () => {
  it.each([
    ['shield-check', icons.ShieldCheck],
    ['gamepad-2', icons.Gamepad2],
    ['link-horizontal', icons.LinkHorizontal],
  ])('finds %s', (name, glyph) => {
    expect(lucideIcon(name)).toBe(glyph)
  })

  // lucide-react 1.85.0 renamed these and kept the old names as deprecated aliases.
  it.each([
    ['link-2', icons.LinkHorizontal],
    ['unlink', icons.LinkBroken],
    ['bike', icons.PersonCycling],
    ['accessibility', icons.PersonWheelchairMobility],
    ['bar-chart-3', icons.ChartColumn],
  ])('finds the renamed icon for its old name %s', (name, glyph) => {
    expect(lucideIcon(name)).toBe(glyph)
  })

  it.each([' shield-check ', 'Shield Check', 'shield_check'])(
    'forgives the spelling %j, as before',
    (name) => {
      expect(lucideIcon(name)).toBe(icons.ShieldCheck)
    },
  )

  it.each([
    undefined,
    null,
    '',
    '   ',
    'not-an-icon',
    'icon',
    'icons',
    'lucide-provider',
    'create-lucide-icon',
    'use-lucide-context',
    'shield-check-icon',
    'lucide-shield-check',
    'constructor',
    '__proto__',
    'to-string',
    'has-own-property',
  ])('finds nothing for %j', (name) => {
    expect(lucideIcon(name)).toBeUndefined()
  })
})

describe('lucideNameStatus', () => {
  it('tells current names from old ones', () => {
    expect(lucideNameStatus('link-horizontal')).toBe('current')
    expect(lucideNameStatus('link-2')).toBe('renamed')
    expect(lucideNameStatus('not-an-icon')).toBe('unknown')
  })

  it('matches names as Lucide does, so a hyphen before a digit may be left out', () => {
    expect(lucideNameStatus('gamepad2')).toBe('current')
    expect(lucideIcon('gamepad2')).toBe(icons.Gamepad2)
  })

  it.each([
    'Shield-Check',
    'shield_check',
    ' shield-check',
    'shield check',
    'shield--check',
    '-shield',
  ])('wants a lowercase kebab-case name, not %j', (name) => {
    expect(lucideNameStatus(name)).toBe('unknown')
  })
})

describe('seed content', () => {
  it('uses current Lucide names only, so an update that renames one fails here', () => {
    const names = new Set<string>()
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) {
        value.forEach(walk)
      } else if (value && typeof value === 'object') {
        for (const [key, inner] of Object.entries(value)) {
          if (key === 'icon' && typeof inner === 'string') names.add(inner)
          else walk(inner)
        }
      }
    }
    walk([products, services, pages])
    expect(names.size).toBeGreaterThan(30)
    expect([...names].filter((name) => lucideNameStatus(name) !== 'current')).toEqual([])
  })
})

describe('Icon', () => {
  it('draws the renamed icon for an old name', () => {
    expect(Icon({ name: 'link-2' })?.type).toBe(icons.LinkHorizontal)
  })

  it('renders nothing for an unknown name and warns once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      expect(Icon({ name: 'no-such-icon-1' })).toBeNull()
      expect(Icon({ name: 'no-such-icon-1' })).toBeNull()
      expect(Icon({ name: '' })).toBeNull()
      expect(Icon({ name: null })).toBeNull()
      expect(warn).toHaveBeenCalledTimes(1)
      expect(warn.mock.calls[0]?.[0]).toContain('"no-such-icon-1"')
    } finally {
      warn.mockRestore()
    }
  })
})
