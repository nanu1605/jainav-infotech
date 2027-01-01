import { editorConfigFactory } from '@payloadcms/richtext-lexical'
import { getPayload, type Payload, type Where } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import type { Media, Product, ProductFeatureGridBlock } from '@/payload-types'

import { legalPages, products } from '../../scripts/seed/content'
import {
  ensureProduct,
  hindiUpdate,
  legalBody,
  seed,
  withScreenshots,
  type SeedSummary,
} from '../../scripts/seed/seed'

let payload: Payload

beforeAll(async () => {
  payload = await getPayload({ config })
})

/** Where a write sets a web address ('externalUrl', 'secondaryLinks.0.url'). */
const addressPaths = (value: unknown, path = ''): string[] => {
  if (Array.isArray(value)) return value.flatMap((row, i) => addressPaths(row, `${path}${i}.`))
  if (!value || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, v]) =>
    key === 'url' || key === 'externalUrl' ? [`${path}${key}`] : addressPaths(v, `${path}${key}.`),
  )
}

const isFeatureGrid = (
  block: NonNullable<Product['layout']>[number],
): block is ProductFeatureGridBlock => block.blockType === 'featureGrid'

/** The seeded Clokrix draft in one language, without falling back to English. */
const clokrix = async (locale: 'en' | 'hi') =>
  (
    await payload.find({
      collection: 'products',
      where: { slug: { equals: 'clokrix' } },
      draft: true,
      locale,
      fallbackLocale: false,
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
  ).docs[0]

describe('seed', () => {
  it('runs twice safely and keeps English and Hindi values apart', async () => {
    await seed(payload)
    const counts = async () =>
      Promise.all(
        (
          [
            'products',
            'plans',
            'services',
            'pages',
            'faqs',
            'legal-pages',
            'team',
            'redirects',
            'media',
          ] as const
        ).map(async (collection) => (await payload.count({ collection })).totalDocs),
      )
    const edited = async () =>
      (
        await payload.find({
          collection: 'products',
          draft: true,
          pagination: false,
          sort: 'id',
          select: { updatedAt: true },
          depth: 0,
          overrideAccess: true,
        })
      ).docs.map(({ id, updatedAt }) => [id, updatedAt])
    const before = [await counts(), await edited()]

    const second = await seed(payload)
    expect(second.created).toEqual([])
    expect([await counts(), await edited()]).toEqual(before)

    const [en, hi] = [await clokrix('en'), await clokrix('hi')]
    expect(en?.tagline).toBe('Know your machine.')
    expect(hi?.tagline).toBe('अपनी मशीन को जानिए।')
    expect(hi?.hiStatus).toBe('draft')
    // Block rows are shared across locales; only their localized leaves differ.
    expect(en?.layout?.[0]?.id).toBe(hi?.layout?.[0]?.id)
    expect(en?.layout?.[0]).toMatchObject({
      blockType: 'productHero',
      heading: 'Know your machine.',
    })
    expect(hi?.layout?.[0]).toMatchObject({
      blockType: 'productHero',
      heading: 'अपनी मशीन को जानिए।',
    })
  })

  it.each(products.map((doc) => [doc.en.name, doc] as const))(
    'gives %s its logo when it creates the product, and only then',
    async (name, seeded) => {
      // Under a slug of its own: a database seeded before the logos keeps the products it has.
      const slug = `${seeded.en.slug}-logo-${Date.now()}`
      const doc = { ...seeded, en: { ...seeded.en, slug } }
      const summary: SeedSummary = { created: [], skipped: [] }
      const pictures = async () =>
        (await payload.count({ collection: 'media', overrideAccess: true })).totalDocs
      const before = await pictures()
      const id = await ensureProduct(payload, summary, doc)
      const read = (locale: 'en' | 'hi') =>
        payload.findByID({
          collection: 'products',
          id,
          locale,
          fallbackLocale: false,
          draft: true,
          depth: 1,
          overrideAccess: true,
        })
      const [en, hi] = [(await read('en')).logo as Media, (await read('hi')).logo as Media]
      try {
        expect(summary.created).toEqual([`products:${slug}`])
        expect(en).toMatchObject({ alt: `${name} logo`, mimeType: 'image/png', width: 1024 })
        expect(hi).toMatchObject({ id: en.id, alt: `${name} का लोगो` })
        // Payload adds a number (menumesh-logo-1.png) when the name is taken.
        const file = seeded.logo.file.split('/').at(-1)!.replace('.png', '')
        expect(en.filename).toMatch(new RegExp(`^${file}(-\\d+)?\\.png$`))
        expect(await pictures()).toBe(before + 1)

        // The product is there without a logo, like one seeded before the logos: it stays so.
        await payload.update({
          collection: 'products',
          id,
          data: { logo: null },
          draft: true,
          depth: 0,
          overrideAccess: true,
        })
        const without = await read('en')
        expect(without.logo ?? null).toBeNull()
        expect(await ensureProduct(payload, summary, doc)).toBe(id)
        expect(summary.skipped).toEqual([`products:${slug}`])
        expect(await read('en')).toEqual(without)
        expect(await pictures()).toBe(before + 1)
      } finally {
        await payload.delete({ collection: 'products', id, overrideAccess: true })
        await payload.delete({
          collection: 'media',
          where: { id: { equals: en.id } },
          context: { disableRevalidate: true },
          overrideAccess: true,
        })
      }
    },
  )

  it("fills Clokrix's page for Windows and Mac, with links to its own site", async () => {
    const seeded = products.find((doc) => doc.en.slug === 'clokrix')!
    // Under a slug of its own, like MenuMesh below: the seed never overwrites an older Clokrix.
    const slug = `clokrix-seed-${Date.now()}`
    const created = await payload.create({
      collection: 'products',
      data: { ...structuredClone(await withScreenshots(payload, seeded.en)), slug },
      draft: true,
      locale: 'en',
      depth: 0,
      overrideAccess: true,
    })
    const gallery = (doc: Product) =>
      doc.layout?.flatMap((block) =>
        block.blockType === 'screenshots' ? (block.images ?? []).map((row) => row.image) : [],
      ) as number[]
    try {
      const update = hindiUpdate('products', created, seeded.hi)
      await payload.update({
        collection: 'products',
        id: created.id,
        locale: 'hi',
        data: update as Partial<Product>,
        draft: true,
        depth: 0,
        overrideAccess: true,
      })
      const read = (locale: 'en' | 'hi') =>
        payload.findByID({
          collection: 'products',
          id: created.id,
          locale,
          fallbackLocale: false,
          draft: true,
          depth: 0,
          overrideAccess: true,
        })
      const [en, hi] = [await read('en'), await read('hi')]

      const site = 'https://clokrix.jainavinfotech.in'
      expect(en).toMatchObject({
        platforms: ['windows', 'macos'],
        hostingMode: 'external',
        externalUrl: site,
        primaryButton: { type: 'visit' },
        secondaryLinks: [
          { kind: 'other', label: 'Buy Pro for Windows', url: `${site}/buy` },
          { kind: 'other', label: 'Download for Windows', url: `${site}/download` },
          { kind: 'other', label: 'Clokrix for Mac', url: `${site}/mac` },
        ],
      })
      expect(hi.secondaryLinks?.map((link) => link.label)).toEqual([
        'Windows के लिए Pro ख़रीदें',
        'Windows के लिए डाउनलोड करें',
        'Mac के लिए Clokrix',
      ])
      // Hindi has no addresses of its own: its page and /go/clokrix?lang=hi use the English ones.
      expect(hi.externalUrl ?? null).toBeNull()
      expect(hi.secondaryLinks?.map((link) => link.url ?? null)).toEqual([null, null, null])

      // Display-only tiers; Pro is bought, and Clokrix downloaded, on the Clokrix site.
      const pricing = (doc: Product) => doc.layout?.find((block) => block.blockType === 'pricing')
      expect(pricing(en)).toMatchObject({
        source: 'manual',
        tiers: [
          { name: 'Free', price: '₹0' },
          { name: 'Pro for Windows', price: '₹199 a month' },
          { name: 'Pro for Mac', price: '₹299 a month' },
        ],
      })
      expect(pricing(hi)).toMatchObject({
        tiers: [
          { name: 'फ़्री', price: '₹0' },
          { name: 'Windows के लिए प्रो', price: '₹199 प्रति माह' },
          { name: 'Mac के लिए प्रो', price: '₹299 प्रति माह' },
        ],
      })
      // No "See full pricing": /buy shows only the Windows key's prices.
      expect(pricing(en)?.fullPricingUrl ?? null).toBeNull()
      // The same amounts in both languages, each on its own tier.
      for (const doc of [en, hi]) {
        const amounts = pricing(doc)?.tiers?.map((tier) =>
          [tier.price, ...(tier.features ?? []).map((feature) => feature.text)]
            .join(' ')
            .match(/[₹$][\d,.]*\d/g),
        )
        expect(amounts).toEqual([
          ['₹0'],
          ['₹199', '₹10,000', '$5.99', '$100'],
          ['₹299', '₹15,000', '$8.99', '$180'],
        ])
      }
      expect(en.layout?.some((block) => block.blockType === 'download')).toBe(false)

      // The terms, privacy and refunds pages are linked, not copied, in both languages.
      const richText = (doc: Product) => {
        const block = doc.layout?.find((b) => b.blockType === 'richText')
        const json = JSON.stringify(block?.content)
        return {
          text: [...json.matchAll(/"text":"([^"]*)"/g)].map((match) => match[1]).join(''),
          links: [...json.matchAll(/"url":"([^"]*)"/g)].map((match) => match[1]),
        }
      }
      expect(richText(en).text).toBe(
        'Before you buyClokrix Pro is sold by Jainav Infotech on Clokrix’s own website, where its own terms apply. Read the terms of sale, the privacy page and the refunds page, then buy Pro for Windows or Pro for Mac.',
      )
      expect(richText(hi).text).toContain('ख़रीदने से पहले')
      expect(richText(hi).text).not.toMatch(/Before|Read/)
      for (const doc of [en, hi]) {
        expect(richText(doc).links).toEqual([
          `${site}/terms`,
          `${site}/privacy`,
          `${site}/refunds`,
          `${site}/buy`,
          // Each key has a page of its own.
          `${site}/buy?p=mac`,
        ])
      }

      // Every English text on the page has a Hindi one of its own.
      const localized = (value: unknown, path = ''): Record<string, string> =>
        value && typeof value === 'object'
          ? Object.assign(
              {},
              ...Object.entries(value).map(([key, v]) =>
                typeof v === 'string'
                  ? /^(eyebrow|heading|subheading|intro|title|text|label|minimum|recommended|name)$/.test(
                      key,
                    ) && { [`${path}${key}`]: v }
                  : localized(v, `${path}${key}.`),
              ),
            )
          : {}
      const [enTexts, hiTexts] = [localized(en.layout), localized(hi.layout)]
      expect(Object.keys(hiTexts)).toEqual(Object.keys(enTexts))
      const same = Object.values(enTexts).filter((text) => Object.values(hiTexts).includes(text))
      expect(same.sort()).toEqual(['Mac', 'Windows'])

      // Six pictures, the same rows in both languages, described in each.
      expect(gallery(en)).toHaveLength(6)
      expect(gallery(hi)).toEqual(gallery(en))
      for (const id of gallery(en)) {
        const { alt } = (await payload.findByID({
          collection: 'media',
          id,
          locale: 'all',
          depth: 0,
          overrideAccess: true,
        })) as unknown as { alt: { en: string; hi: string } }
        expect(alt.en).toBeTruthy()
        expect(alt.hi).toMatch(/[\u0900-\u097F]/)
      }

      // The page publishes: every icon name and address passes the checks.
      await payload.update({
        collection: 'products',
        id: created.id,
        data: { _status: 'published' },
        depth: 0,
        context: { disableRevalidate: true },
        overrideAccess: true,
      })
    } finally {
      await payload.delete({ collection: 'products', id: created.id, overrideAccess: true })
      await payload.delete({
        collection: 'media',
        where: { id: { in: gallery(created) } },
        context: { disableRevalidate: true },
        overrideAccess: true,
      })
      await payload.delete({
        collection: 'short-links',
        where: { slug: { equals: slug } },
        overrideAccess: true,
      })
    }
  })

  it('sends the vanity and old Clokrix paths to its page', async () => {
    await seed(payload)
    const product = await clokrix('en')
    const redirect = async (from: string) =>
      (
        await payload.find({
          collection: 'redirects',
          where: { from: { equals: from } },
          limit: 1,
          depth: 0,
          overrideAccess: true,
        })
      ).docs[0]
    for (const from of ['/clokrix', '/products/vyro']) {
      expect(await redirect(from), from).toMatchObject({
        type: '308',
        to: { type: 'reference', reference: { relationTo: 'products', value: product?.id } },
      })
    }
    // A database seeded before the rename keeps its /vyro redirect to the old VYRO product (the
    // seed never overwrites), so only its presence is checked.
    expect(await redirect('/vyro')).toBeDefined()
  })

  it('sends the old Baby page to Beckon’s, for now', async () => {
    await seed(payload)
    const find = async (collection: 'products' | 'redirects', where: Where) =>
      (
        await payload.find({
          collection,
          where,
          draft: true,
          limit: 1,
          depth: 0,
          overrideAccess: true,
        })
      ).docs[0]
    const beckon = await find('products', { slug: { equals: 'beckon' } })
    expect(beckon).toBeDefined()
    expect(await find('redirects', { from: { equals: '/products/baby' } })).toMatchObject({
      // Temporary: browsers and search engines don't keep a 307.
      type: '307',
      to: { type: 'reference', reference: { relationTo: 'products', value: beckon?.id } },
    })
  })

  it("leaves a copied row's link address to fall back to English in Hindi", async () => {
    const en = await payload.create({
      collection: 'products',
      data: {
        name: 'Seed rule',
        slug: `seed-rule-${Date.now()}`,
        tagline: 'Tagline',
        type: 'saas',
        category: 'other',
        status: 'live',
        hostingMode: 'external',
        externalUrl: 'https://rule.example/',
        accentColor: '#123456',
        primaryButton: { type: 'demo', labelOverride: 'Book', url: 'https://cal.example/rule' },
        secondaryLinks: [{ kind: 'docs', label: 'Docs', url: 'https://rule.example/docs' }],
        hiStatus: 'missing',
      },
      draft: true,
      locale: 'en',
      depth: 0,
      overrideAccess: true,
    })
    try {
      await payload.update({
        collection: 'products',
        id: en.id,
        locale: 'hi',
        data: hindiUpdate('products', en, {
          primaryButton: { labelOverride: 'बुक करें' },
          secondaryLinks: [{ label: 'डॉक्स' }],
        }) as Partial<Product>,
        draft: true,
        depth: 0,
        overrideAccess: true,
      })
      const read = async (locale: 'en' | 'hi', fallback: boolean) =>
        payload.findByID({
          collection: 'products',
          id: en.id,
          locale,
          ...(!fallback && { fallbackLocale: false as const }),
          draft: true,
          depth: 0,
          overrideAccess: true,
        })
      const own = await read('hi', false)
      expect(own.primaryButton).toMatchObject({ type: 'demo', labelOverride: 'बुक करें' })
      expect(own.primaryButton?.url ?? null).toBeNull()
      expect(own.secondaryLinks).toMatchObject([{ kind: 'docs', label: 'डॉक्स' }])
      expect(own.secondaryLinks?.[0]?.url ?? null).toBeNull()
      expect(await read('hi', true)).toMatchObject({
        primaryButton: { url: 'https://cal.example/rule' },
        secondaryLinks: [{ url: 'https://rule.example/docs' }],
      })
      expect(await read('en', false)).toMatchObject({
        primaryButton: { labelOverride: 'Book', url: 'https://cal.example/rule' },
        secondaryLinks: [{ label: 'Docs', url: 'https://rule.example/docs' }],
      })
    } finally {
      await payload.delete({ collection: 'products', id: en.id, overrideAccess: true })
    }
  })

  it("fills MenuMesh's page in both languages, with Hindi links to its Hindi pages", async () => {
    const menumesh = products.find((doc) => doc.en.slug === 'menumesh')!
    // Created the way the seed creates it, under a slug of its own: a database seeded earlier
    // keeps the MenuMesh it has, because the seed never overwrites.
    const slug = `menumesh-seed-${Date.now()}`
    const created = await payload.create({
      collection: 'products',
      data: { ...structuredClone(menumesh.en), slug },
      draft: true,
      locale: 'en',
      depth: 0,
      overrideAccess: true,
    })
    try {
      const update = hindiUpdate('products', created, menumesh.hi)
      // Hindi gets an address of its own only where the Hindi patch sets one.
      expect(addressPaths(update).sort()).toEqual([
        'externalUrl',
        'secondaryButton.url',
        'secondaryLinks.0.url',
        'secondaryLinks.1.url',
      ])
      await payload.update({
        collection: 'products',
        id: created.id,
        locale: 'hi',
        data: update as Partial<Product>,
        draft: true,
        depth: 0,
        overrideAccess: true,
      })
      const read = (locale: 'en' | 'hi') =>
        payload.findByID({
          collection: 'products',
          id: created.id,
          locale,
          fallbackLocale: false,
          draft: true,
          depth: 0,
          overrideAccess: true,
        })
      const [en, hi] = [await read('en'), await read('hi')]

      expect(en).toMatchObject({
        status: 'live',
        hiStatus: 'draft',
        externalUrl: 'https://menumesh.in',
        primaryButton: { type: 'visit' },
        secondaryButton: {
          type: 'demo',
          labelOverride: 'Open the demo',
          url: 'https://menumesh.in/demo',
        },
        secondaryLinks: [
          { kind: 'other', label: 'Start free trial', url: 'https://menumesh.in/signup' },
          { kind: 'other', label: 'Pricing', url: 'https://menumesh.in/pricing' },
        ],
      })
      expect(hi).toMatchObject({
        externalUrl: 'https://menumesh.in/hi',
        secondaryButton: {
          type: 'demo',
          labelOverride: 'डेमो खोलें',
          url: 'https://menumesh.in/hi/demo',
        },
        secondaryLinks: [
          { kind: 'other', label: 'फ़्री ट्रायल शुरू करें', url: 'https://menumesh.in/hi/signup' },
          { kind: 'other', label: 'कीमतें', url: 'https://menumesh.in/hi/pricing' },
        ],
      })
      // The Visit button keeps its default label in both languages.
      for (const doc of [en, hi]) expect(doc.primaryButton?.labelOverride ?? null).toBeNull()

      const titles = (doc: Product) =>
        doc.layout?.find(isFeatureGrid)?.items?.map((item) => item.title)
      expect(titles(en)).toEqual([
        'Table QR ordering',
        'Menu in English and Hindi',
        'Approve the first order',
        'Live board for waiters',
        'Kitchen view',
        'Bills in one tap',
        'Menu from a photo',
        'Ready for a Wi-Fi drop',
        'Sales and reports',
      ])
      expect(titles(hi)).toEqual([
        'टेबल QR ऑर्डरिंग',
        'अंग्रेज़ी और हिन्दी में मेन्यू',
        'पहले ऑर्डर की मंज़ूरी',
        'वेटरों का लाइव बोर्ड',
        'किचन स्क्रीन',
        'एक टैप में बिल',
        'फ़ोटो से मेन्यू',
        'Wi-Fi जाए तो भी चिंता नहीं',
        'बिक्री और रिपोर्ट',
      ])
      const band = (doc: Product) => doc.layout?.find((block) => block.blockType === 'ctaBand')
      expect(band(en)).toMatchObject({
        heading: 'Bring QR ordering to your restaurant',
        text: 'Try MenuMesh free for 14 days on the Growth plan. No commission on your sales.',
        useProductButtons: true,
      })
      expect(band(hi)).toMatchObject({
        heading: 'अपने रेस्टोरेंट में QR ऑर्डरिंग लाएँ',
        text: 'MenuMesh को Growth प्लान पर 14 दिन मुफ़्त आज़माएँ। आपकी बिक्री पर कोई कमीशन नहीं।',
      })
      // MenuMesh's own spelling of Hindi, and no prices: they stay on menumesh.in.
      expect(JSON.stringify(hi)).not.toContain('हिंदी')
      for (const doc of [en, hi]) {
        expect(JSON.stringify(doc)).not.toContain('₹')
        expect(doc.layout?.some((block) => block.blockType === 'pricing')).toBe(false)
      }

      // The page publishes, and its short link follows the page's language.
      await payload.update({
        collection: 'products',
        id: created.id,
        data: { _status: 'published' },
        depth: 0,
        context: { disableRevalidate: true },
        overrideAccess: true,
      })
      const link = await payload.find({
        collection: 'short-links',
        where: { slug: { equals: slug } },
        locale: 'all',
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      expect(link.docs[0]?.destination).toEqual({
        en: 'https://menumesh.in',
        hi: 'https://menumesh.in/hi',
      })
    } finally {
      await payload.delete({ collection: 'products', id: created.id, overrideAccess: true })
      await payload.delete({
        collection: 'short-links',
        where: { slug: { equals: slug } },
        overrideAccess: true,
      })
    }
  })

  it('has every legal page in both languages, with the same structure and placeholders', async () => {
    const editorConfig = await editorConfigFactory.default({ config: payload.config })
    const shape = (json: string) => ({
      headings: json.match(/"type":"heading"/g)?.length,
      placeholders: [...new Set(json.match(/\{\{[A-Z0-9_]+\}\}/g))].sort(),
      links: json.match(/"url":"[^"]*"/g)?.sort(),
    })
    for (const { en: page } of legalPages) {
      const slug = page.slug as string
      const [en, hi] = (['en', 'hi'] as const).map((locale) =>
        JSON.stringify(legalBody(editorConfig, slug, locale)),
      ) as [string, string]
      expect(shape(hi), slug).toEqual(shape(en))
      expect(shape(en).headings, slug).toBeGreaterThan(0)
      // Markdown the converter didn't understand would show up as literal text.
      for (const json of [en, hi]) expect(json, slug).not.toMatch(/\*|\]\(|"text":"#/)
    }
  })
})
