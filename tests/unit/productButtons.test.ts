import { describe, expect, it } from 'vitest'

import { goHref, resolveProductButton } from '@/lib/productButtons'

const vyro = { slug: 'vyro', status: 'live', hostingMode: 'hosted', externalUrl: null } as const
const menumesh = {
  slug: 'menumesh',
  status: 'live',
  hostingMode: 'external',
  externalUrl: 'https://menumesh.example',
} as const
const release = { version: '1.2.0', sizeBytes: 12_000_000 }
const ctx = {
  locale: 'en',
  releases: { stable: release, beta: null },
  storeEnabled: false,
  schedulerUrl: null,
} as const

describe('resolveProductButton (spec §8.5)', () => {
  it('coming soon overrides every button with the waitlist', () => {
    const soon = { ...menumesh, status: 'coming-soon' } as const
    for (const type of ['visit', 'download', 'buy', 'demo', 'contact'] as const) {
      expect(resolveProductButton({ type }, soon, ctx)).toMatchObject({
        kind: 'waitlist',
        href: '/products/menumesh#waitlist',
      })
    }
    expect(resolveProductButton(null, soon, ctx)?.kind).toBe('waitlist')
  })

  it('no button configured shows nothing', () => {
    expect(resolveProductButton(null, vyro, ctx)).toBeNull()
    expect(resolveProductButton({ type: null }, vyro, ctx)).toBeNull()
  })

  it('visit goes through the tracked /go/ redirect in a new tab', () => {
    expect(resolveProductButton({ type: 'visit' }, menumesh, ctx)).toEqual({
      kind: 'visit',
      label: null,
      href: '/go/menumesh',
      external: true,
    })
    expect(resolveProductButton({ type: 'visit' }, vyro, ctx)).toBeNull()
  })

  it("visit follows the page's language: English as before, ?lang= elsewhere", () => {
    expect(resolveProductButton({ type: 'visit' }, menumesh, ctx)?.href).toBe('/go/menumesh')
    expect(resolveProductButton({ type: 'visit' }, menumesh, { ...ctx, locale: 'hi' })).toEqual({
      kind: 'visit',
      label: null,
      href: '/go/menumesh?lang=hi',
      external: true,
    })
    expect(goHref('clokrix', 'en')).toBe('/go/clokrix')
    expect(goHref('clokrix', 'hi')).toBe('/go/clokrix?lang=hi')
  })

  it('only the Visit button carries the language', () => {
    const hi = { ...ctx, locale: 'hi' } as const
    expect(resolveProductButton({ type: 'download' }, vyro, hi)?.href).toBe(
      '/api/v1/downloads/vyro/latest?channel=stable',
    )
    expect(resolveProductButton({ type: 'contact' }, vyro, hi)?.href).toBe('/contact?product=vyro')
  })

  it('download needs a published release on its channel, else the waitlist', () => {
    expect(resolveProductButton({ type: 'download' }, vyro, ctx)).toMatchObject({
      kind: 'download',
      href: '/api/v1/downloads/vyro/latest?channel=stable',
      version: '1.2.0',
      sizeBytes: 12_000_000,
    })
    expect(resolveProductButton({ type: 'download', channel: 'beta' }, vyro, ctx)?.kind).toBe(
      'waitlist',
    )
  })

  it('a beta offers its beta build, and only the waitlist until one is published', () => {
    const beta = {
      slug: 'try-me',
      status: 'beta',
      hostingMode: 'external',
      externalUrl: null,
    } as const
    const button = { type: 'download', channel: 'beta' } as const
    // The stable release in ctx doesn't stand in for the missing beta one.
    expect(resolveProductButton(button, beta, ctx)).toEqual({
      kind: 'waitlist',
      label: null,
      href: '/products/try-me#waitlist',
    })
    expect(
      resolveProductButton(button, beta, { ...ctx, releases: { stable: null, beta: release } }),
    ).toMatchObject({
      kind: 'download',
      href: '/api/v1/downloads/try-me/latest?channel=beta',
      version: '1.2.0',
    })
  })

  it('buy links to the plan on the pricing page, disabled until the store opens', () => {
    const plan = { name: 'Pro', code: 'pro' }
    expect(resolveProductButton({ type: 'buy', plan }, vyro, ctx)).toEqual({
      kind: 'buy',
      label: null,
      href: '/products/vyro/pricing#plan-pro',
      plan: 'Pro',
      disabled: true,
    })
    expect(
      resolveProductButton({ type: 'buy', plan }, vyro, { ...ctx, storeEnabled: true }),
    ).toMatchObject({ disabled: false })
    expect(resolveProductButton({ type: 'buy', plan }, menumesh, ctx)).toBeNull()
  })

  it('demo uses the button URL, then the scheduler, then falls back to contact', () => {
    const own = resolveProductButton({ type: 'demo', url: 'https://cal.com/x' }, menumesh, {
      ...ctx,
      schedulerUrl: 'https://cal.com/default',
    })
    expect(own).toMatchObject({ kind: 'demo', href: 'https://cal.com/x' })
    expect(
      resolveProductButton({ type: 'demo' }, menumesh, {
        ...ctx,
        schedulerUrl: 'https://cal.com/d',
      }),
    ).toMatchObject({ kind: 'demo', href: 'https://cal.com/d' })
    expect(resolveProductButton({ type: 'demo' }, menumesh, ctx)).toMatchObject({
      kind: 'contact',
      href: '/contact?product=menumesh',
    })
  })

  it('contact preselects the product; label overrides pass through', () => {
    expect(resolveProductButton({ type: 'contact', labelOverride: 'Ask us' }, vyro, ctx)).toEqual({
      kind: 'contact',
      label: 'Ask us',
      href: '/contact?product=vyro',
    })
  })
})

describe('withUtm (spec §8.6)', () => {
  it('adds missing UTM defaults and keeps ones the destination sets', async () => {
    const { withUtm } = await import('@/lib/links')
    expect(withUtm('https://menumesh.example/', 'menumesh', null)).toBe(
      'https://menumesh.example/?utm_source=jainav&utm_medium=site&utm_campaign=menumesh',
    )
    expect(
      withUtm('https://x.example/?utm_source=mail&a=1', 'x', { medium: 'footer', campaign: '' }),
    ).toBe('https://x.example/?utm_source=mail&a=1&utm_medium=footer&utm_campaign=x')
  })
})
