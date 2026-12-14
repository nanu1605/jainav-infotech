import { isolateObjectProperty, type CollectionAfterChangeHook, type TypedLocale } from 'payload'

import type { Product } from '@/payload-types'
import { isDraftWrite } from '@/plugins/liveDoc'

/**
 * A localized field read with locale 'all' is an object keyed by locale, though Payload's types
 * give its single-language type.
 */
const byLocale = (value: unknown): Record<string, string | null | undefined> =>
  value && typeof value === 'object' ? (value as Record<string, string | null | undefined>) : {}

/**
 * Spec §8.6: a published product with a Visit button keeps the short link /go/{slug} pointing at
 * its external URL, so the button's clicks are counted. Each language keeps its own destination:
 * English is the product's English URL; another language gets the product's own URL in that
 * language, or none, so /go/{slug}?lang= falls back to English. Draft saves change nothing.
 */
export const syncShortLink: CollectionAfterChangeHook<Product> = async ({
  collection,
  doc,
  req,
}) => {
  if (isDraftWrite(req, collection.slug) || doc._status !== 'published') return doc
  const visits = [doc.primaryButton?.type, doc.secondaryButton?.type].includes('visit')
  const localization = req.payload.config.localization
  if (!visits || !doc.slug || !localization) return doc
  // The config holds plain strings; the generated types know the configured codes.
  const defaultLocale = localization.defaultLocale as TypedLocale
  const localeCodes = localization.localeCodes as TypedLocale[]

  // `doc` holds one language, with fallbacks filled in: read every language's own value. Nested
  // Local API calls set req.locale, so they get a request whose locale is their own.
  const localReq = () => isolateObjectProperty(req, ['locale', 'fallbackLocale'])
  const product = await req.payload.findByID({
    collection: 'products',
    id: doc.id,
    locale: 'all',
    depth: 0,
    select: { externalUrl: true },
    overrideAccess: true,
    req: localReq(),
  })
  const urls = byLocale(product.externalUrl)
  if (!urls[defaultLocale]) return doc
  const wanted = Object.fromEntries(localeCodes.map((locale) => [locale, urls[locale] || null]))

  const { docs } = await req.payload.find({
    collection: 'short-links',
    where: { slug: { equals: doc.slug } },
    limit: 1,
    depth: 0,
    locale: 'all',
    overrideAccess: true,
    req: localReq(),
  })
  const existing = docs[0]
  if (!existing) {
    const created = await req.payload.create({
      collection: 'short-links',
      data: {
        slug: doc.slug,
        destination: wanted[defaultLocale]!,
        active: true,
        notes: `Kept in sync with the ${doc.name} product page.`,
      },
      locale: defaultLocale,
      depth: 0,
      overrideAccess: true,
      req: localReq(),
    })
    for (const locale of localeCodes) {
      if (locale === defaultLocale || !wanted[locale]) continue
      await req.payload.update({
        collection: 'short-links',
        id: created.id,
        data: { destination: wanted[locale] },
        locale,
        depth: 0,
        overrideAccess: true,
        req: localReq(),
      })
    }
    return doc
  }

  const current = byLocale(existing.destination)
  for (const locale of localeCodes) {
    const activate = locale === defaultLocale && !existing.active
    if ((current[locale] || null) === wanted[locale] && !activate) continue
    await req.payload.update({
      collection: 'short-links',
      id: existing.id,
      // An empty destination outside English makes /go/ fall back to the English one.
      data: { destination: wanted[locale], ...(locale === defaultLocale && { active: true }) },
      locale,
      depth: 0,
      overrideAccess: true,
      req: localReq(),
    })
  }
  return doc
}
