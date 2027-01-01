import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import {
  convertMarkdownToLexical,
  editorConfigFactory,
  type SanitizedServerEditorConfig,
} from '@payloadcms/richtext-lexical'
import type { CollectionSlug, Payload, RequiredDataFromCollectionSlug, Where } from 'payload'

import * as content from './content'
import type { HiPatch, SeedProduct } from './content'
import { withHindi } from './withHindi'

// Seeds never trigger page revalidation (spec §3) and never overwrite existing content:
// anything already present (matched by its natural key) is left exactly as editors left it.
const context = { disableRevalidate: true }

export type SeedSummary = { created: string[]; skipped: string[] }

/**
 * Localized web addresses inside rows and groups (docs/decisions.md, "Per-language link
 * addresses"). The Hindi update leaves them out of the English rows it copies, so Hindi has no
 * address of its own and falls back to the English one until an editor sets a Hindi address.
 */
const FALLBACK_TO_ENGLISH: Partial<Record<CollectionSlug, readonly string[]>> = {
  products: ['primaryButton.url', 'secondaryButton.url', 'secondaryLinks.url'],
}

/** The Hindi update for a just-created English document (see withHindi). */
export const hindiUpdate = (collection: CollectionSlug, en: unknown, hi: HiPatch) =>
  withHindi(en, hi, { unset: FALLBACK_TO_ENGLISH[collection] })

type Entry<S extends CollectionSlug> = {
  collection: S
  label: string
  where: Where
  en: RequiredDataFromCollectionSlug<S> | Partial<RequiredDataFromCollectionSlug<S>>
  hi: HiPatch
  /** Localized values written as a whole (rich text has no row ids to match). */
  hiRaw?: Record<string, unknown>
  /** The English data to create instead of `en`, made only when it is needed (uploads pictures). */
  prepare?: () => Promise<Entry<S>['en']>
  /** Draft-enabled collections are seeded as drafts: Appendix A content is "to confirm". */
  draft: boolean
}

async function ensure<S extends CollectionSlug>(
  payload: Payload,
  summary: SeedSummary,
  { collection, label, where, en, hi, hiRaw, prepare, draft }: Entry<S>,
): Promise<number> {
  // Payload's per-collection option types don't narrow through a generic slug; the Entry type
  // above keeps the seed data itself type-checked, so the Local API is called untyped here.
  const local = payload as unknown as {
    find(o: object): Promise<{ docs: { id: number }[] }>
    create(o: object): Promise<{ id: number } & Record<string, unknown>>
    update(o: object): Promise<unknown>
  }
  const found = await local.find({
    collection,
    where,
    limit: 1,
    depth: 0,
    draft,
    pagination: false,
    overrideAccess: true,
  })
  const existing = found.docs[0]
  if (existing) {
    summary.skipped.push(label)
    return existing.id
  }
  const doc = await local.create({
    collection,
    // Clone: seed data shares row objects between documents, and Payload writes ids onto rows.
    data: structuredClone(prepare ? await prepare() : en),
    locale: 'en',
    draft,
    depth: 0,
    context,
    overrideAccess: true,
  })
  // Nothing to write in Hindi for a collection without localized fields (redirects).
  if (Object.keys(hi).length || hiRaw) {
    await local.update({
      collection,
      id: doc.id,
      locale: 'hi',
      data: { ...(hindiUpdate(collection, doc, hi) as object), ...hiRaw },
      draft,
      depth: 0,
      context,
      overrideAccess: true,
    })
  }
  summary.created.push(label)
  return doc.id
}

/**
 * A legal page's text as rich text. It lives in Markdown files so that it reads as a document in
 * review; rich text has no row ids to match, so the Hindi body is written as a whole value.
 */
export const legalBody = (
  editorConfig: SanitizedServerEditorConfig,
  slug: string,
  locale: 'en' | 'hi',
) =>
  convertMarkdownToLexical({
    editorConfig,
    markdown: readFileSync(new URL(`./legal/${slug}.${locale}.md`, import.meta.url), 'utf8'),
  })

/** Uploads a picture from scripts/seed/assets, with its description in both languages. */
async function uploadImage(
  payload: Payload,
  file: string,
  alt: { en: string; hi: string },
  focalPoint: { focalX?: number; focalY?: number } = {},
): Promise<number> {
  const { id } = await payload.create({
    collection: 'media',
    data: { alt: alt.en, ...focalPoint },
    filePath: fileURLToPath(new URL(`./assets/${file}`, import.meta.url)),
    locale: 'en',
    depth: 0,
    context,
    overrideAccess: true,
  })
  await payload.update({
    collection: 'media',
    id,
    data: { alt: alt.hi },
    locale: 'hi',
    depth: 0,
    context,
    overrideAccess: true,
  })
  return id
}

type ProductData = RequiredDataFromCollectionSlug<'products'>

/** Clokrix's page with its screenshots, uploaded here, in the gallery the seed leaves empty. */
export async function withScreenshots<D extends Partial<ProductData>>(
  payload: Payload,
  en: D,
): Promise<D> {
  const images: { image: number }[] = []
  for (const { file, alt } of content.clokrixScreenshots) {
    images.push({ image: await uploadImage(payload, `clokrix/${file}`, alt) })
  }
  const layout = en.layout?.map((block) =>
    block.blockType === 'screenshots' ? { ...block, images } : block,
  )
  return { ...en, layout }
}

/**
 * Creates a product with its logo and, for Clokrix, its screenshots. One that is already there
 * stays as it is, even without a logo: no picture is uploaded for it.
 */
export const ensureProduct = (
  payload: Payload,
  summary: SeedSummary,
  { logo, ...doc }: SeedProduct,
) =>
  ensure(payload, summary, {
    collection: 'products',
    label: `products:${doc.en.slug}`,
    where: { slug: { equals: doc.en.slug } },
    draft: true,
    ...doc,
    prepare: async () => ({
      ...(doc.en.slug === 'clokrix' ? await withScreenshots(payload, doc.en) : doc.en),
      logo: await uploadImage(payload, logo.file, logo.alt),
    }),
  })

/**
 * The founder section's photo and quote, added once (the uploaded photo marks it done) and only
 * where the founder has none, so databases seeded before them get them too.
 */
async function ensureFounderFeature(payload: Payload, summary: SeedSummary, founderId: number) {
  const label = 'team:founder-feature'
  // `like`: Payload renames the file (tanishq-jain-1.jpg) when the name is taken on disk.
  const found = await payload.find({
    collection: 'media',
    where: { filename: { like: 'tanishq-jain' } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  if (found.docs.length) {
    summary.skipped.push(label)
    return
  }
  // Tanishq's portrait (2026-10-16), cropped to 4:5 at 1200 × 1500, with the focal point on the
  // face for square and small crops.
  const photo = await uploadImage(
    payload,
    'tanishq-jain.jpg',
    { en: 'Tanishq Jain', hi: 'तनिष्क जैन' },
    { focalX: 50, focalY: 30 },
  )
  const quotes = { en: content.founder.en.quote, hi: content.founder.hi.quote as string }
  for (const locale of ['en', 'hi'] as const) {
    const founder = await payload.findByID({
      collection: 'team',
      id: founderId,
      locale,
      fallbackLocale: false,
      depth: 0,
      overrideAccess: true,
    })
    const data = {
      ...(locale === 'en' && !founder.photo && { photo }),
      ...(!founder.quote && { quote: quotes[locale] }),
    }
    if (Object.keys(data).length) {
      await payload.update({
        collection: 'team',
        id: founderId,
        data,
        locale,
        depth: 0,
        context,
        overrideAccess: true,
      })
    }
  }
  summary.created.push(label)
}

export async function seed(payload: Payload): Promise<SeedSummary> {
  const summary: SeedSummary = { created: [], skipped: [] }

  // Local owner account for development (credentials live only in the gitignored .env).
  const { DEV_ADMIN_EMAIL, DEV_ADMIN_PASSWORD } = process.env
  if (process.env.NODE_ENV !== 'production' && DEV_ADMIN_EMAIL && DEV_ADMIN_PASSWORD) {
    const { totalDocs } = await payload.count({ collection: 'users', overrideAccess: true })
    if (totalDocs === 0) {
      await payload.create({
        collection: 'users',
        data: {
          email: DEV_ADMIN_EMAIL,
          password: DEV_ADMIN_PASSWORD,
          name: 'Dev owner',
          roles: ['owner'],
        },
        depth: 0,
        context,
        overrideAccess: true,
      })
      summary.created.push('users:dev-owner')
    } else summary.skipped.push('users:dev-owner')
  }

  // The seed creates no plans: Clokrix, the only product that had them, is sold on its own site
  // since 2026-11-27. `pnpm seed:store` adds a sample product with plans for local store tests.
  const productIds: Record<string, number> = {}
  for (const doc of content.products) {
    productIds[doc.en.slug] = await ensureProduct(payload, summary, doc)
  }

  // Vanity and old paths (spec §7, §8.6), e.g. /vyro → 308 → /products/clokrix. The catch-all
  // page and the product pages look them up for paths they don't know.
  for (const { from, product, temporary } of content.redirects) {
    await ensure(payload, summary, {
      collection: 'redirects',
      label: `redirects:${from}`,
      where: { from: { equals: from } },
      draft: false,
      en: {
        from,
        to: {
          type: 'reference',
          reference: { relationTo: 'products', value: productIds[product] },
        },
        type: temporary ? '307' : '308',
      },
      hi: {},
    })
  }

  for (const { related, ...doc } of content.services) {
    await ensure(payload, summary, {
      collection: 'services',
      label: `services:${doc.en.slug}`,
      where: { slug: { equals: doc.en.slug } },
      draft: true,
      en: { ...doc.en, relatedProducts: related.map((slug) => productIds[slug]) },
      hi: doc.hi,
    })
  }

  const founderId = await ensure(payload, summary, {
    collection: 'team',
    label: 'team:founder',
    where: { founder: { equals: true } },
    draft: false,
    ...content.founder,
  })
  await ensureFounderFeature(payload, summary, founderId)

  for (const doc of content.faqs) {
    await ensure(payload, summary, {
      collection: 'faqs',
      label: `faqs:${doc.en.question}`,
      where: { question: { equals: doc.en.question } },
      draft: false,
      ...doc,
    })
  }

  for (const doc of content.pages) {
    await ensure(payload, summary, {
      collection: 'pages',
      label: `pages:${doc.en.slug}`,
      where: { slug: { equals: doc.en.slug } },
      draft: true,
      ...doc,
    })
  }

  const editorConfig = await editorConfigFactory.default({ config: payload.config })
  for (const doc of content.legalPages) {
    const slug = doc.en.slug as string
    await ensure(payload, summary, {
      collection: 'legal-pages',
      label: `legal-pages:${slug}`,
      where: { slug: { equals: slug } },
      draft: true,
      en: { ...doc.en, body: legalBody(editorConfig, slug, 'en') },
      hi: doc.hi,
      hiRaw: { body: legalBody(editorConfig, slug, 'hi') },
    })
  }

  const settings = await payload.findGlobal({
    slug: 'site-settings',
    depth: 0,
    overrideAccess: true,
  })
  if (!settings.updatedAt) {
    const en = await payload.updateGlobal({
      slug: 'site-settings',
      locale: 'en',
      data: content.siteSettings.en,
      depth: 0,
      context,
      overrideAccess: true,
    })
    await payload.updateGlobal({
      slug: 'site-settings',
      locale: 'hi',
      data: withHindi(en, content.siteSettings.hi) as typeof content.siteSettings.en,
      depth: 0,
      context,
      overrideAccess: true,
    })
    summary.created.push('site-settings')
  } else summary.skipped.push('site-settings')

  // Checkout records the Terms and EULA versions a buyer accepts: start with the seeded Terms
  // draft's, and 0.1 for a product's EULA (none is seeded, see content.commerceSettings). The
  // refund window that Refunds and Cancellation states is seeded with them.
  const commerce = await payload.findGlobal({
    slug: 'commerce-settings',
    depth: 0,
    overrideAccess: true,
  })
  if (!commerce.updatedAt) {
    await payload.updateGlobal({
      slug: 'commerce-settings',
      data: content.commerceSettings,
      depth: 0,
      context,
      overrideAccess: true,
    })
    summary.created.push('commerce-settings')
  } else summary.skipped.push('commerce-settings')

  const nav = await payload.findGlobal({ slug: 'navigation', depth: 0, overrideAccess: true })
  if (!nav.header?.length && !nav.footer?.length) {
    const en = await payload.updateGlobal({
      slug: 'navigation',
      locale: 'en',
      data: structuredClone(content.navigation.en),
      depth: 0,
      context,
      overrideAccess: true,
    })
    await payload.updateGlobal({
      slug: 'navigation',
      locale: 'hi',
      data: withHindi(en, content.navigation.hi) as typeof content.navigation.en,
      depth: 0,
      context,
      overrideAccess: true,
    })
    summary.created.push('navigation')
  } else summary.skipped.push('navigation')

  return summary
}
