/**
 * pnpm seed:legal-refresh [apply] — puts the texts in scripts/seed/legal into legal pages that have
 * never been published, as a new draft in both languages. The seed never overwrites a document, so
 * a database seeded before a text changed keeps the old drafts until this runs.
 *
 * Without `apply` it writes nothing and prints, for each page and language, a short hash of the
 * stored draft and of the file. With `apply` it saves a new draft where they differ, then reads it
 * back. Only the body is written, and the previous draft stays in the page's versions. A page that
 * has ever been published is left alone: its text changes in the admin, where the Owner reviews it.
 *
 * `apply` is a word, not a flag, because `payload run` passes on only positional arguments.
 */
import { createHash } from 'node:crypto'

import config from '@payload-config'
import { editorConfigFactory } from '@payloadcms/richtext-lexical'
import { getPayload } from 'payload'

import { legalPages } from './content'
import { legalBody } from './seed'

const apply = process.argv.slice(2).includes('apply')
const LOCALES = ['en', 'hi'] as const
const context = { disableRevalidate: true }

/**
 * The text as compared: keys sorted, because Postgres keeps rich text as jsonb, which stores keys in
 * its own order, and no `id`, because the Markdown converter gives every link a new random one.
 */
const canonical = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(canonical)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.keys(value)
            .filter((key) => key !== 'id')
            .sort()
            .map((key) => [key, canonical((value as Record<string, unknown>)[key])]),
        )
      : value
const hash = (value: unknown) =>
  createHash('sha256')
    .update(JSON.stringify(canonical(value ?? null)))
    .digest('hex')
    .slice(0, 12)

const payload = await getPayload({ config })
const editorConfig = await editorConfigFactory.default({ config: payload.config })

/** Each language's stored body. With locale 'all', a localized field comes back keyed by locale. */
async function storedBodies(slug: string) {
  const { docs } = await payload.find({
    collection: 'legal-pages',
    where: { slug: { equals: slug } },
    draft: true,
    locale: 'all',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const page = docs[0]
  if (!page) return null
  // The generated type describes one locale; locale 'all' returns { en, hi } for localized fields.
  const body = (page.body ?? {}) as unknown as Partial<Record<(typeof LOCALES)[number], unknown>>
  return { id: page.id, body }
}

let changing = 0
for (const { en } of legalPages) {
  const slug = en.slug as string
  const label = `legal-pages:${slug}`
  const stored = await storedBodies(slug)
  if (!stored) {
    payload.logger.info(`${label}: not in this database; pnpm seed creates it`)
    continue
  }
  const files = Object.fromEntries(
    LOCALES.map((locale) => [locale, legalBody(editorConfig, slug, locale)]),
  ) as Record<(typeof LOCALES)[number], ReturnType<typeof legalBody>>
  const hashes = LOCALES.map(
    (locale) => `${locale} ${hash(stored.body[locale])} file ${hash(files[locale])}`,
  ).join(', ')
  const differing = LOCALES.filter((locale) => hash(stored.body[locale]) !== hash(files[locale]))
  const [versions, publishedVersions] = await Promise.all(
    [false, true].map(async (published) => {
      const parent = { parent: { equals: stored.id } }
      const { totalDocs } = await payload.findVersions({
        collection: 'legal-pages',
        where: published
          ? { and: [parent, { 'version._status': { equals: 'published' } }] }
          : parent,
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      return totalDocs
    }),
  )
  // The seed saves two versions (English, then Hindi); more means someone saved the page since.
  const name = `${label} (#${stored.id}, ${versions} versions)`
  if (publishedVersions) {
    payload.logger.info(`${name}: published before, left alone (${hashes})`)
    continue
  }
  if (!differing.length) {
    payload.logger.info(`${name}: current (${hashes})`)
    continue
  }
  changing++
  if (!apply) {
    payload.logger.info(`${name}: would update ${differing.join(' and ')} (${hashes})`)
    continue
  }
  for (const locale of differing) {
    await payload.update({
      collection: 'legal-pages',
      id: stored.id,
      locale,
      draft: true,
      data: { body: files[locale] },
      depth: 0,
      overrideAccess: true,
      context,
    })
  }
  const after = await storedBodies(slug)
  const wrong = LOCALES.filter((locale) => hash(after?.body[locale]) !== hash(files[locale]))
  if (wrong.length) throw new Error(`${name}: ${wrong.join(' and ')} still differ after the update`)
  payload.logger.info(`${name}: updated ${differing.join(' and ')} (${hashes})`)
}

payload.logger.info(
  apply
    ? `Legal refresh: ${changing} draft pages updated.`
    : `Legal refresh, dry run: ${changing} draft pages would change. Add "apply" to write them.`,
)
