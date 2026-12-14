/**
 * Per-language link addresses (docs/decisions.md, "Per-language link addresses"): a product's
 * external URL, its buttons' demo URLs and its secondary links' URLs, and a short link's
 * destination, are localized. An empty Hindi address reads as the English one, Hindi addresses are
 * optional, and English stays required where it was required before.
 */
import { getPayload, ValidationError, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

let payload: Payload
const run = `ll${Date.now()}`
const cleanup: { collection: 'products' | 'short-links'; id: number }[] = []

const EN = {
  site: 'https://app.example/',
  demo: 'https://cal.example/app',
  docs: 'https://app.example/docs',
}
const HI = {
  site: 'https://app.example/hi/',
  demo: 'https://cal.example/app-hi',
  docs: 'https://app.example/hi/docs',
}

const productData = (slug: string) => ({
  name: 'Localized links',
  slug,
  tagline: 'Tagline',
  type: 'saas' as const,
  category: 'other' as const,
  status: 'live' as const,
  hostingMode: 'external' as const,
  externalUrl: EN.site,
  accentColor: '#123456',
  primaryButton: { type: 'visit' as const },
  secondaryButton: { type: 'demo' as const, url: EN.demo },
  secondaryLinks: [{ kind: 'docs' as const, url: EN.docs }],
  hiStatus: 'missing' as const,
})

async function product(slug: string, { publish = true, externalUrl = EN.site } = {}) {
  const doc = await payload.create({
    collection: 'products',
    data: {
      ...productData(slug),
      externalUrl,
      ...(publish && { _status: 'published' as const }),
    },
    draft: !publish,
    locale: 'en',
    depth: 0,
    overrideAccess: true,
  })
  cleanup.push({ collection: 'products', id: doc.id })
  return doc
}

const read = async (id: number, locale: 'en' | 'hi', fallback = true) =>
  payload.findByID({
    collection: 'products',
    id,
    locale,
    ...(!fallback && { fallbackLocale: false as const }),
    depth: 0,
    overrideAccess: true,
  })

/** The field paths a write's validation rejected (empty when the write succeeded). */
async function rejected(write: Promise<unknown>): Promise<string[]> {
  try {
    await write
  } catch (err) {
    if (err instanceof ValidationError) return err.data.errors.map((e) => e.path)
    throw err
  }
  return []
}

beforeAll(async () => {
  payload = await getPayload({ config })
})

afterAll(async () => {
  for (const { collection, id } of cleanup.reverse()) {
    await payload.delete({ collection, id, overrideAccess: true }).catch(() => undefined)
  }
  const links = await payload.find({
    collection: 'short-links',
    where: { slug: { like: run } },
    depth: 0,
    overrideAccess: true,
  })
  for (const link of links.docs) {
    await payload.delete({ collection: 'short-links', id: link.id, overrideAccess: true })
  }
})

describe('reading in Hindi', () => {
  it('falls back to the English address at the top level, in a group and in an array row', async () => {
    const { id } = await product(`${run}-read`)
    // A Hindi save of other fields leaves every Hindi address unset.
    await payload.update({
      collection: 'products',
      id,
      locale: 'hi',
      data: { tagline: 'हिंदी टैगलाइन' },
      depth: 0,
      overrideAccess: true,
    })
    const own = await read(id, 'hi', false)
    expect(own.externalUrl ?? null).toBeNull()
    expect(own.secondaryButton?.url ?? null).toBeNull()
    expect(own.secondaryLinks?.[0]?.url ?? null).toBeNull()
    const english = {
      externalUrl: EN.site,
      secondaryButton: { url: EN.demo },
      secondaryLinks: [{ url: EN.docs }],
    }
    expect(await read(id, 'hi')).toMatchObject({ tagline: 'हिंदी टैगलाइन', ...english })

    // Empty strings read the same way.
    const row = own.secondaryLinks![0]!.id!
    await payload.update({
      collection: 'products',
      id,
      locale: 'hi',
      data: {
        externalUrl: '',
        secondaryButton: { type: 'demo', url: '' },
        secondaryLinks: [{ id: row, kind: 'docs', url: '' }],
      },
      depth: 0,
      overrideAccess: true,
    })
    expect(await read(id, 'hi')).toMatchObject(english)

    // Hindi's own addresses win in Hindi, and English keeps its own.
    await payload.update({
      collection: 'products',
      id,
      locale: 'hi',
      data: {
        externalUrl: HI.site,
        secondaryButton: { type: 'demo', url: HI.demo },
        secondaryLinks: [{ id: row, kind: 'docs', url: HI.docs }],
      },
      depth: 0,
      overrideAccess: true,
    })
    expect(await read(id, 'hi')).toMatchObject({
      externalUrl: HI.site,
      secondaryButton: { url: HI.demo },
      secondaryLinks: [{ url: HI.docs }],
    })
    expect(await read(id, 'en')).toMatchObject(english)
  })

  it('keeps Hindi addresses unset when the Hindi edit form is saved as loaded', async () => {
    const { id } = await product(`${run}-form`)
    // The admin edit view loads a document this way (@payloadcms/next getDocumentData).
    const loaded = await payload.findByID({
      collection: 'products',
      id,
      locale: 'hi',
      fallbackLocale: false,
      draft: true,
      depth: 0,
      overrideAccess: true,
    })
    expect(loaded.externalUrl ?? null).toBeNull()
    const { id: _id, createdAt: _created, updatedAt: _updated, plans: _plans, ...form } = loaded
    await payload.update({
      collection: 'products',
      id,
      locale: 'hi',
      data: { ...form, tagline: 'हिंदी टैगलाइन' },
      depth: 0,
      overrideAccess: true,
    })
    const own = await read(id, 'hi', false)
    expect(own.tagline).toBe('हिंदी टैगलाइन')
    expect(own.externalUrl ?? null).toBeNull()
    expect(own.secondaryButton?.url ?? null).toBeNull()
    expect(own.secondaryLinks?.[0]?.url ?? null).toBeNull()
    expect(await read(id, 'en')).toMatchObject({ externalUrl: EN.site, tagline: 'Tagline' })
  })
})

describe('validation per language', () => {
  it('publishes in Hindi with every Hindi address empty', async () => {
    const draft = await product(`${run}-hi-publish`, { publish: false })
    expect(
      await rejected(
        payload.update({
          collection: 'products',
          id: draft.id,
          locale: 'hi',
          data: { tagline: 'हिंदी टैगलाइन', _status: 'published' },
          depth: 0,
          overrideAccess: true,
        }),
      ),
    ).toEqual([])
    const row = (await read(draft.id, 'en')).secondaryLinks![0]!.id!
    expect(
      await rejected(
        payload.update({
          collection: 'products',
          id: draft.id,
          locale: 'hi',
          data: {
            externalUrl: '',
            secondaryButton: { type: 'demo', url: '' },
            secondaryLinks: [{ id: row, kind: 'docs', url: '' }],
          },
          depth: 0,
          overrideAccess: true,
        }),
      ),
    ).toEqual([])
    expect((await read(draft.id, 'hi')).externalUrl).toBe(EN.site)
  })

  it('keeps English required: a secondary link address, and the external URL for Visit', async () => {
    const { id } = await product(`${run}-en-required`)
    const row = (await read(id, 'en')).secondaryLinks![0]!.id!
    const update = (data: Record<string, unknown>) =>
      payload.update({
        collection: 'products',
        id,
        locale: 'en',
        data,
        depth: 0,
        overrideAccess: true,
      })
    expect(
      await rejected(update({ secondaryLinks: [{ id: row, kind: 'docs', url: '' }] })),
    ).toEqual(['secondaryLinks.0.url'])
    expect(await rejected(update({ externalUrl: '' }))).toEqual(['primaryButton.type'])
    expect(await rejected(update({ externalUrl: 'ftp://app.example/' }))).toEqual(['externalUrl'])
  })

  it('needs the English external URL for Visit even when Hindi has its own', async () => {
    // Drafts skip validation, so an English draft can lack the address.
    const draft = await product(`${run}-no-english`, { publish: false, externalUrl: '' })
    const publishHindi = (data: Record<string, unknown>) =>
      payload.update({
        collection: 'products',
        id: draft.id,
        locale: 'hi',
        data: { ...data, _status: 'published' },
        depth: 0,
        overrideAccess: true,
      })
    expect(await rejected(publishHindi({ externalUrl: HI.site }))).toEqual(['primaryButton.type'])

    await payload.update({
      collection: 'products',
      id: draft.id,
      locale: 'en',
      data: { externalUrl: EN.site },
      draft: true,
      depth: 0,
      overrideAccess: true,
    })
    expect(await rejected(publishHindi({}))).toEqual([])
  })

  it('requires a short link destination in English only', async () => {
    expect(
      await rejected(
        payload.create({
          collection: 'short-links',
          data: { slug: `${run}-none` },
          locale: 'en',
          depth: 0,
          overrideAccess: true,
        }),
      ),
    ).toEqual(['destination'])

    const link = await payload.create({
      collection: 'short-links',
      data: { slug: `${run}-link`, destination: EN.site },
      locale: 'en',
      depth: 0,
      overrideAccess: true,
    })
    cleanup.push({ collection: 'short-links', id: link.id })
    const update = (locale: 'en' | 'hi', destination: string | null) =>
      payload.update({
        collection: 'short-links',
        id: link.id,
        data: { destination },
        locale,
        depth: 0,
        overrideAccess: true,
      })
    expect(await rejected(update('hi', HI.site))).toEqual([])
    expect(await rejected(update('hi', null))).toEqual([])
    expect(await rejected(update('hi', 'javascript:alert(1)'))).toEqual(['destination'])
    expect(await rejected(update('en', ''))).toEqual(['destination'])
  })
})
