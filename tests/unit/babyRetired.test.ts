import { readdirSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import en from '../../messages/en.json'
import hi from '../../messages/hi.json'
import * as content from '../../scripts/seed/content'

/** Every string in a value, by its place ("products.0.en.name"). */
const strings = (value: unknown, path: string[] = []): [string, string][] => {
  if (typeof value === 'string') return [[path.join('.'), value]]
  if (!value || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, v]) => strings(v, [...path, key]))
}

const naming = (pattern: RegExp, ...values: [string, unknown][]) =>
  values
    .flatMap(([name, value]) => strings(value, [name]))
    .filter(([, text]) => pattern.test(text))
    .map(([place]) => place)

const BABY = /\bbaby\b|बेबी/i

describe('Baby, discontinued on 2026-12-31', () => {
  it('is in no seeded text', () => {
    // The legal pages' texts are files of their own (next test); the old address is checked below.
    const { redirects, ...seeded } = content
    expect(redirects.length).toBeGreaterThan(0)
    expect(naming(BABY, ['seed', seeded])).toEqual([])
    // The same walk does find the products that are there.
    expect(naming(/\bBeckon\b/, ['seed', seeded])).toContain(
      'seed.navigation.hi.footer.0.links.2.label',
    )
  })

  it('is in no legal text', () => {
    const folder = new URL('../../scripts/seed/legal/', import.meta.url)
    const files = readdirSync(folder).filter((name) => name.endsWith('.md'))
    expect(files).toHaveLength(12) // six pages in two languages
    const texts = files.map((name): [string, unknown] => [
      name,
      readFileSync(new URL(name, folder), 'utf8'),
    ])
    expect(naming(BABY, ...texts)).toEqual([])
  })

  it('is in no message but its hero animation’s, which the unpublished page still uses', () => {
    const places = naming(BABY, ['en', en], ['hi', hi])
    expect(places.length).toBeGreaterThan(0)
    expect(places.filter((place) => !/^(en|hi)\.ui\.demo\.baby\./.test(place))).toEqual([])
  })

  it('sends its old address to Beckon, for now', () => {
    expect(content.redirects.filter(({ from }) => BABY.test(from))).toEqual([
      { from: '/products/baby', product: 'beckon', temporary: true },
    ])
    // The other old addresses moved for good.
    expect(content.redirects.filter((r) => r.temporary)).toHaveLength(1)
  })

  it('has Beckon in its place on the home page, never called private', () => {
    const beckon = content.products.find((doc) => doc.en.slug === 'beckon')!
    expect(beckon.en.featured).toBe(true)
    const home = content.pages.find((page) => page.en.slug === 'home')!
    expect(home.en.layout?.[0]).toMatchObject({
      chips: [
        { href: '/products/menumesh' },
        { href: '/products/clokrix' },
        { label: 'A voice assistant', href: '/products/beckon' },
        { href: '/services' },
      ],
    })
    // Beckon handles requests online: no text may promise that they stay on the PC.
    const claims = /private (voice )?assistant|on-device|(निजी|प्राइवेट) (वॉइस )?असिस्टेंट/i
    expect(naming(claims, ['seed', content], ['en', en], ['hi', hi])).toEqual([])
  })
})
