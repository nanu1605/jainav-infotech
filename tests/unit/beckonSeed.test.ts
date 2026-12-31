import { describe, expect, it } from 'vitest'

import { resolveProductButton } from '@/lib/productButtons'

import { products } from '../../scripts/seed/content'
import { withHindi } from '../../scripts/seed/withHindi'

const seeded = products.find((doc) => doc.en.slug === 'beckon')!

/** Every text a visitor reads, by its place on the page. */
const texts = (value: unknown, path = ''): Record<string, string> =>
  value && typeof value === 'object'
    ? Object.assign(
        {},
        ...Object.entries(value).map(([key, v]) =>
          typeof v === 'string'
            ? /^(tagline|summary|eyebrow|heading|subheading|intro|title|text)$/.test(key) && {
                [`${path}${key}`]: v,
              }
            : texts(v, `${path}${key}.`),
        ),
      )
    : {}

describe('Beckon, coming soon', () => {
  it('has a Hindi text of its own for every English one', () => {
    const en = texts(seeded.en)
    // The seed saves the English page first, then this Hindi update over it.
    const hi = texts(withHindi(seeded.en, seeded.hi))
    expect(Object.keys(hi).sort()).toEqual(Object.keys(en).sort())
    expect(Object.keys(en).filter((place) => en[place] === hi[place])).toEqual([])
    // Everything is in Hindi script but one title, a name that Hindi writes this way too.
    expect(Object.values(hi).filter((text) => !/[ऀ-ॿ]/.test(text))).toEqual(['Windows PC'])
  })

  it('offers the waitlist and nothing to download, even once a beta build exists', () => {
    const { slug, status, hostingMode, primaryButton } = seeded.en
    const button = resolveProductButton(
      primaryButton,
      { slug: slug!, status, hostingMode },
      { locale: 'en', releases: { beta: { version: '0.3.0' } }, storeEnabled: true },
    )
    expect(status).toBe('coming-soon')
    expect(button).toEqual({ kind: 'waitlist', label: null, href: '/products/beckon#waitlist' })
  })
})
