import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { postgresAdapter } from '@payloadcms/db-postgres'
import { redirectsPlugin } from '@payloadcms/plugin-redirects'
import { seoPlugin } from '@payloadcms/plugin-seo'
import type { GenerateTitle, GenerateURL } from '@payloadcms/plugin-seo/types'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { s3Storage } from '@payloadcms/storage-s3'
import { buildConfig, type EmailAdapter, type RootLivePreviewConfig } from 'payload'
import sharp from 'sharp'

import { contentEditors, staff } from './access/roles'
import { AuditLog } from './collections/AuditLog'
import { Changelog } from './collections/Changelog'
import { Coupons } from './collections/Coupons'
import { Activations, Licenses, Trials } from './collections/Licensing'
import { CustomerSessions, OtpChallenges } from './collections/CustomerAuth'
import { Customers } from './collections/Customers'
import { DailyStats } from './collections/DailyStats'
import { DataRequests } from './collections/DataRequests'
import { Docs } from './collections/Docs'
import { Faqs } from './collections/Faqs'
import { Installers } from './collections/Installers'
import { InvoiceCounters, Invoices } from './collections/Invoices'
import { Jobs } from './collections/Jobs'
import { Leads } from './collections/Leads'
import { LegalPages } from './collections/LegalPages'
import { Media } from './collections/Media'
import { Orders } from './collections/Orders'
import { Pages } from './collections/Pages'
import { Plans } from './collections/Plans'
import { Posts } from './collections/Posts'
import { PrivateFiles } from './collections/PrivateFiles'
import { Products } from './collections/Products'
import { Releases } from './collections/Releases'
import { Services } from './collections/Services'
import { ShortLinks } from './collections/ShortLinks'
import { Team } from './collections/Team'
import { Testimonials } from './collections/Testimonials'
import { Users } from './collections/Users'
import { WaitlistDeliveries, WaitlistEmails } from './collections/WaitlistEmails'
import { WebhookEvents } from './collections/WebhookEvents'
import { CommerceSettings } from './globals/CommerceSettings'
import { Navigation } from './globals/Navigation'
import { RetentionSettings } from './globals/RetentionSettings'
import { SiteSettings } from './globals/SiteSettings'
import { revalidateCollection } from './hooks/revalidate'
import { jobs } from './jobs'
import { outboxAdapter } from './lib/outbox'
import { watchIdleConnections } from './lib/postgresPool'
import type { ResendAdapterArgs } from './lib/resend'
import { docPaths, publicPath, type RoutedCollection } from './lib/routes'
import { migrations } from './migrations'
import { auditPlugin } from './plugins/audit'
import { defaultLocaleRequiredPlugin } from './plugins/defaultLocaleRequired'
import { liveDocPlugin } from './plugins/liveDoc'

const dirname = path.dirname(fileURLToPath(import.meta.url))
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'

const SEO_COLLECTIONS = [
  'pages',
  'products',
  'services',
  'posts',
] as const satisfies RoutedCollection[]

const generateTitle: GenerateTitle = ({ doc }) => {
  const name = doc?.title ?? doc?.name
  return name ? `${name} | Jainav Infotech` : 'Jainav Infotech'
}

/**
 * Live preview (spec §20 Phase 3) in the admin's current language: the iframe enters draft mode
 * through /api/v1/preview, which checks the admin session, then shows the page.
 */
const livePreviewURL: NonNullable<RootLivePreviewConfig['url']> = async ({
  collectionConfig,
  data,
  locale,
  req,
}) => {
  const slug = collectionConfig?.slug
  let pagePath: string | null = null
  if (slug === 'docs' && data.product && data.slug) {
    const productId = typeof data.product === 'object' ? data.product.id : data.product
    const [product, docs] = await Promise.all([
      req.payload.findByID({
        collection: 'products',
        id: productId,
        depth: 0,
        req,
        overrideAccess: true,
      }),
      req.payload.find({
        collection: 'docs',
        where: { product: { equals: productId } },
        draft: true,
        pagination: false,
        depth: 0,
        req,
        overrideAccess: true,
      }),
    ])
    const path = docPaths(docs.docs).get(data.id)
    pagePath = path ? `/products/${product.slug}/docs/${path.join('/')}` : null
  } else if (slug && slug in publicPath && data.slug) {
    pagePath = publicPath[slug as RoutedCollection](String(data.slug))
  }
  if (!pagePath) return null
  const localized =
    locale.code === 'en' ? pagePath : `/${locale.code}${pagePath === '/' ? '' : pagePath}`
  return `${SITE_URL}/api/v1/preview?path=${encodeURIComponent(localized)}`
}

/**
 * Resend's adapter (src/lib/resend.ts), loaded at the first send: it is server-only, and outside
 * Next (the Payload CLI: migrate, seed, run) that package can't be resolved, so a static import
 * would stop every CLI command.
 */
const resendEmail =
  (args: ResendAdapterArgs): EmailAdapter =>
  (init) => ({
    name: 'resend-rest',
    defaultFromAddress: args.defaultFromAddress,
    defaultFromName: args.defaultFromName,
    sendEmail: async (message) =>
      (await import('./lib/resend')).resendAdapter(args)(init).sendEmail(message),
  })

const generateURL: GenerateURL = ({ doc, collectionConfig, locale }) => {
  const toPath = collectionConfig?.slug && publicPath[collectionConfig.slug as RoutedCollection]
  if (!toPath || !doc?.slug) return SITE_URL
  const pagePath = toPath(String(doc.slug))
  if (!locale || locale === 'en') return `${SITE_URL}${pagePath}`
  return `${SITE_URL}/${locale}${pagePath === '/' ? '' : pagePath}`
}

// Cloudflare R2 when configured; Payload's local disk otherwise (spec §2). `alwaysInsertFields`
// keeps the schema identical either way, so dev and prod migrations don't drift.
const storageEnabled = Boolean(process.env.S3_ENDPOINT && process.env.S3_BUCKET)
const privateStorageEnabled = Boolean(process.env.S3_ENDPOINT && process.env.S3_PRIVATE_BUCKET)
const s3Config = {
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION || 'auto',
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID ?? '',
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? '',
  },
}
const publicFileURL =
  (base: string | undefined) =>
  ({ filename, prefix }: { filename: string; prefix?: string }) =>
    `${base ?? ''}/${[prefix, encodeURIComponent(filename)].filter(Boolean).join('/')}`

const INSTALLER_MAX_BYTES = 512 * 1024 * 1024

export default buildConfig({
  serverURL: SITE_URL,
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
    meta: {
      titleSuffix: '- Jainav Admin',
      defaultOGImageType: 'off',
      // The site's own icons (pnpm brand:assets); Payload's favicon shows otherwise.
      icons: [
        { rel: 'icon', type: 'image/png', sizes: '512x512', url: '/icon.png' },
        { rel: 'apple-touch-icon', type: 'image/png', sizes: '180x180', url: '/apple-icon.png' },
      ],
    },
    livePreview: {
      url: livePreviewURL,
      collections: ['pages', 'products', 'services', 'posts', 'jobs', 'legal-pages', 'docs'],
      breakpoints: [
        { label: 'Mobile', name: 'mobile', width: 375, height: 812 },
        { label: 'Tablet', name: 'tablet', width: 768, height: 1024 },
        { label: 'Desktop', name: 'desktop', width: 1440, height: 900 },
      ],
    },
    components: {
      graphics: {
        Logo: '@/components/admin/AdminLogo#AdminLogo',
        Icon: '@/components/admin/AdminIcon#AdminIcon',
      },
      afterNavLinks: ['@/components/admin/ReportsNav#ReportsNav'],
      views: {
        reports: { Component: '@/components/admin/ReportsView#ReportsView', path: '/reports' },
      },
    },
  },
  // Order sets the admin sidebar: Content · Products · Store · Leads · Settings · System.
  collections: [
    Pages,
    Posts,
    Services,
    Faqs,
    Testimonials,
    Team,
    Jobs,
    LegalPages,
    Media,
    Products,
    Plans,
    Releases,
    Installers,
    Docs,
    Changelog,
    Orders,
    Invoices,
    Customers,
    Coupons,
    Licenses,
    Activations,
    Trials,
    Leads,
    WaitlistEmails,
    DataRequests,
    PrivateFiles,
    ShortLinks,
    Users,
    AuditLog,
    DailyStats,
    WebhookEvents,
    InvoiceCounters,
    OtpChallenges,
    CustomerSessions,
    WaitlistDeliveries,
  ],
  globals: [SiteSettings, CommerceSettings, RetentionSettings, Navigation],
  // Monthly reports (spec §10). Imported on use: server-only modules can't load in the Payload CLI.
  endpoints: [
    {
      path: '/reports/ca',
      method: 'get',
      handler: async (req) => (await import('./lib/reports')).caReportEndpoint(req),
    },
    {
      path: '/reports/leads',
      method: 'get',
      handler: async (req) => (await import('./lib/reports')).leadsReportEndpoint(req),
    },
  ],
  jobs,
  // Spec §6: field-level localization, English default, fallback on.
  localization: {
    locales: [
      { code: 'en', label: 'English' },
      { code: 'hi', label: 'हिंदी', fallbackLocale: 'en' },
    ],
    defaultLocale: 'en',
    fallback: true,
  },
  editor: lexicalEditor(),
  // Resend when configured (spec §2); otherwise development writes emails to .outbox/.
  email: process.env.RESEND_API_KEY
    ? resendEmail({
        apiKey: process.env.RESEND_API_KEY,
        defaultFromAddress: process.env.EMAIL_FROM || '',
        defaultFromName: 'Jainav Infotech',
      })
    : outboxAdapter,
  graphQL: { disable: true },
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URL || '',
    },
    prodMigrations: migrations,
  }),
  // The adapter gives its pool no 'error' listener, so a connection Postgres closes while idle (a
  // restart) would throw as an uncaught exception (src/lib/postgresPool.ts).
  onInit: (payload) => {
    // Typed as always there, but set only once the adapter has connected to the database.
    const { pool } = payload.db
    if (pool) watchIdleConnections(pool, (fields, msg) => payload.logger.warn(fields, msg))
  },
  // Installers are tens of MB: stream uploads to disk instead of buffering them in memory.
  upload: {
    limits: { fileSize: INSTALLER_MAX_BYTES },
    requestSizeLimit: INSTALLER_MAX_BYTES + 10 * 1024 * 1024,
    useTempFiles: true,
    tempFileDir: os.tmpdir(),
  },
  sharp,
  plugins: [
    // First: rewrites `required` on the localized fields defined above (spec §6).
    defaultLocaleRequiredPlugin,
    seoPlugin({
      collections: [...SEO_COLLECTIONS],
      uploadsCollection: 'media',
      tabbedUI: true,
      generateTitle,
      generateURL,
    }),
    redirectsPlugin({
      collections: ['pages', 'products', 'services', 'posts'],
      redirectTypes: ['301', '302', '307', '308'],
      redirectTypeFieldOverride: { defaultValue: '308' },
      overrides: {
        admin: { group: 'Settings' },
        access: {
          read: staff,
          create: contentEditors,
          update: contentEditors,
          delete: contentEditors,
        },
        hooks: { ...revalidateCollection({ tag: 'redirects' }) },
      },
    }),
    s3Storage({
      enabled: storageEnabled,
      alwaysInsertFields: true,
      bucket: process.env.S3_BUCKET ?? '',
      config: s3Config,
      collections: {
        media: {
          disablePayloadAccessControl: true,
          generateFileURL: publicFileURL(process.env.NEXT_PUBLIC_CDN_URL),
        },
        installers: {
          prefix: 'downloads',
          disablePayloadAccessControl: true,
          generateFileURL: publicFileURL(process.env.DOWNLOADS_BASE_URL),
        },
      },
    }),
    // Private bucket (CVs, Phase 7 invoices). Payload checks read access on
    // /api/private-files/file/:filename, then the plugin redirects to a 5-minute signed URL.
    s3Storage({
      enabled: privateStorageEnabled,
      alwaysInsertFields: true,
      bucket: process.env.S3_PRIVATE_BUCKET ?? '',
      config: s3Config,
      collections: { 'private-files': { signedDownloads: { expiresIn: 300 } } },
    }),
    // Last, so collections added by the plugins above are covered too.
    liveDocPlugin,
    auditPlugin,
  ],
})
