/**
 * Phase 3 public pages (spec §20): every route in both languages, SEO tags per spec §6, product
 * buttons, redirects, feeds and axe. Needs the seeded, published local content (globalSetup).
 * Clokrix, MenuMesh and Beckon are external products, so the hosted sub-pages are the Sample App's,
 * which `pnpm seed:store` adds (development and e2e only).
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

import { settle } from './helpers/settle'

const ROUTES = [
  '/',
  '/products',
  '/products/clokrix',
  '/products/sample-app',
  '/products/sample-app/pricing',
  '/products/sample-app/download',
  '/products/sample-app/changelog',
  '/products/sample-app/docs',
  '/products/sample-app/support',
  '/products/beckon',
  '/services',
  '/services/custom-software',
  '/about',
  '/contact',
  '/careers',
  '/blog',
  '/changelog',
  '/changelog/sample-app',
  '/legal/privacy',
  '/legal/terms',
  '/legal/refunds-cancellation',
  '/legal/shipping-delivery',
  '/legal/cookies',
  '/legal/privacy-requests',
]
const hi = (path: string) => (path === '/' ? '/hi' : `/hi${path}`)

for (const path of ROUTES) {
  for (const [locale, url] of [
    ['en', path],
    ['hi', hi(path)],
  ] as const) {
    test(`${url} renders in ${locale} with one h1`, async ({ page }) => {
      const res = await page.goto(url)
      expect(res?.status()).toBe(200)
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.locator('html')).not.toHaveAttribute('id', '__next_error__')
      await expect(page.locator('h1')).toHaveCount(1)
      await expect(page.locator('main#main')).toBeVisible()
    })
  }
}

test('legal pages show their version; Hindi says English prevails; requests end in the form', async ({
  page,
}) => {
  await page.goto('/legal/privacy')
  await expect(page.getByText(/^Version .+, effective /)).toBeVisible()
  await page.goto('/hi/legal/privacy-requests')
  await expect(page.getByText('अंग्रेज़ी संस्करण मान्य होगा')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'प्राइवेसी अनुरोध भेजें' })).toBeVisible()
})

test('unknown pages 404 inside the site, in the visitor’s language', async ({ page }) => {
  expect((await page.goto('/no-such-page'))?.status()).toBe(404)
  await expect(page.locator('h1')).toHaveText("We couldn't find that page")
  expect((await page.goto('/hi/no-such-page'))?.status()).toBe(404)
  await expect(page.locator('h1')).toHaveText('यह पेज नहीं मिला')
})

test('the founder section shows the photo (a local upload) with a quote', async ({ page }) => {
  await page.goto('/about')
  const founder = page.locator('main article').filter({ hasText: 'About our founder' })
  await expect(founder.locator('blockquote')).not.toBeEmpty()
  const photo = founder.locator('img[src^="/_next/image"]')
  await photo.scrollIntoViewIfNeeded()
  await expect
    .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
})

// Umami's tracker cancels clicks on a tracked <a> and reloads the page: tracking goes on a wrapper.
test('tracked links keep client-side navigation', async ({ page }) => {
  for (const path of ['/', '/products/clokrix', '/products/beckon']) {
    await page.goto(path)
    expect(await page.locator('[data-umami-event]').count()).toBeGreaterThan(0)
    await expect(page.locator('a[data-umami-event]')).toHaveCount(0)
  }
})

// The vanity paths and the page's address before it moved from /products/vyro (2026-11-27).
test('Clokrix’s vanity and old paths redirect permanently and keep the language', async ({
  request,
}) => {
  for (const [from, to] of [
    ['/clokrix', '/products/clokrix'],
    ['/vyro', '/products/clokrix'],
    ['/hi/vyro', '/hi/products/clokrix'],
    ['/products/vyro', '/products/clokrix'],
    ['/hi/products/vyro', '/hi/products/clokrix'],
    // An old sub-page lands on the product page: an external product has none.
    ['/products/vyro/pricing', '/products/clokrix'],
  ]) {
    const res = await request.get(from, { maxRedirects: 0 })
    expect(res.status(), from).toBe(308)
    // Before Next 16.5, a production cache miss repeated the (identical) Location header:
    // compare the first value.
    const location = res.headers().location!.split(',')[0]!.trim()
    expect(new URL(location, 'http://localhost:3000').pathname, from).toBe(to)
  }
})

// Baby was discontinued on 2026-12-31 and Beckon takes its place. Temporary, so nothing keeps it.
test('the old Baby page leads to Beckon’s for now, in the same language', async ({
  page,
  request,
}) => {
  for (const [from, to] of [
    ['/products/baby', '/products/beckon'],
    ['/hi/products/baby', '/hi/products/beckon'],
    // An external product has no sub-pages, so an old one lands on the product page too.
    ['/products/baby/pricing', '/products/beckon'],
  ] as const) {
    const res = await request.get(from, { maxRedirects: 0 })
    expect(res.status(), from).toBe(307)
    const location = res.headers().location!.split(',')[0]!.trim()
    expect(new URL(location, 'http://localhost:3000').pathname, from).toBe(to)
  }
  await page.goto('/hi/products/baby')
  await expect(page).toHaveURL(/\/hi\/products\/beckon$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi')
  await expect(page.locator('h1')).toHaveText('अपने PC से बात करें, काम हो जाएगा।')
})

test('the home page shows Beckon among our products, and not Baby', async ({ page }) => {
  for (const [url, target, title, soon, chip] of [
    ['/', '/products/beckon', 'Our products', 'Coming soon', 'A voice assistant'],
    ['/hi', '/hi/products/beckon', 'हमारे प्रोडक्ट', 'जल्द आ रहा है', 'एक वॉइस असिस्टेंट'],
  ] as const) {
    await page.goto(url)
    const main = page.getByRole('main')
    const showcase = main.locator('section').filter({
      has: page.getByRole('heading', { name: title, exact: true }),
    })
    const card = showcase.getByRole('heading', { name: 'Beckon', exact: true })
    await card.scrollIntoViewIfNeeded()
    await expect(card, url).toBeVisible()
    await expect(card.getByRole('link')).toHaveAttribute('href', target)
    // The only product with the tag.
    await expect(showcase.getByText(soon, { exact: true })).toHaveCount(1)
    await expect(main.getByRole('link', { name: chip, exact: true })).toHaveAttribute(
      'href',
      target,
    )
    expect(await page.locator('body').innerText(), url).not.toMatch(/\bBaby\b/)
    await expect(page.locator('a[href*="/products/baby"]'), url).toHaveCount(0)
  }
})

test('the external Clokrix page links to its own site', async ({ page, request }) => {
  await page.goto('/products/clokrix')
  const hero = page.locator('section').first()
  await expect(hero.getByRole('link', { name: /^Visit Clokrix\b/ })).toHaveAttribute(
    'href',
    '/go/clokrix',
  )
  // Secondary links end in visually hidden "(opens in a new tab)".
  for (const [name, href] of [
    [/^Buy Pro for Windows\b/, 'https://clokrix.jainavinfotech.in/buy'],
    [/^Download for Windows\b/, 'https://clokrix.jainavinfotech.in/download'],
    [/^Clokrix for Mac\b/, 'https://clokrix.jainavinfotech.in/mac'],
  ] as const) {
    const link = hero.getByRole('link', { name })
    await expect(link).toHaveAttribute('href', href)
    await expect(link).toHaveAttribute('target', '_blank')
  }
  for (const price of ['₹199 a month', '₹10,000 once', '₹299 a month', '₹15,000 once']) {
    await expect(page.locator('#pricing')).toContainText(price)
  }
  // Its terms, privacy and refunds are linked, not copied, and each key's own buying page.
  for (const [name, path] of [
    ['terms of sale', 'terms'],
    ['privacy page', 'privacy'],
    ['refunds page', 'refunds'],
    ['Pro for Mac', 'buy?p=mac'],
  ] as const) {
    await expect(page.getByRole('main').getByRole('link', { name })).toHaveAttribute(
      'href',
      `https://clokrix.jainavinfotech.in/${path}`,
    )
  }
  // No hosted sub-pages: pricing, downloads and the rest are on the Clokrix site.
  expect((await page.goto('/products/clokrix/pricing'))?.status()).toBe(404)

  // The Visit button's short link, kept by the product's syncShortLink hook (UTM added).
  const go = await request.get('/go/clokrix', { maxRedirects: 0 })
  expect(go.status()).toBe(302)
  const target = new URL(go.headers().location!)
  expect([target.origin, target.pathname]).toEqual(['https://clokrix.jainavinfotech.in', '/'])
})

test('code-built pages pair both languages through hreflang', async ({ page }) => {
  await page.goto('/hi/products')
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/hi\/products$/)
  for (const lang of ['en', 'hi', 'x-default']) {
    await expect(page.locator(`link[rel="alternate"][hreflang="${lang}"]`)).toHaveCount(1)
  }
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0)
})

test('Hindi pages that are not ready are noindex with a self canonical', async ({ page }) => {
  // The seeded Clokrix page's Hindi status is not "ready".
  await page.goto('/hi/products/clokrix')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    /\/hi\/products\/clokrix$/,
  )
  await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(0)
})

test('product pages carry SoftwareApplication data and their share image', async ({ page }) => {
  await page.goto('/products/clokrix')
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents()
  expect(ld.some((s) => JSON.parse(s)['@type'] === 'SoftwareApplication')).toBe(true)
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    /\/og\/products\/clokrix\.png$/,
  )
})

test('a hosted product without a release offers the waitlist and a disabled Buy Pro', async ({
  page,
}) => {
  await page.goto('/products/sample-app')
  const hero = page.locator('section').first()
  await expect(hero.getByRole('link', { name: 'Join the waitlist' })).toHaveAttribute(
    'href',
    '/products/sample-app#waitlist',
  )
  const buy = hero.getByRole('button', { name: /^Buy / })
  await expect(buy).toHaveAttribute('aria-disabled', 'true')
  await expect(hero.getByText('Available soon')).toBeVisible()
  await expect(page.locator('#waitlist')).toBeVisible()
})

test('a coming-soon product has its tag in the list and on its page, and only the waitlist', async ({
  page,
}) => {
  await page.goto('/products')
  const card = page.getByRole('listitem').filter({
    has: page.getByRole('heading', { name: 'Beckon', exact: true }),
  })
  await expect(card.getByText('Coming soon')).toBeVisible()
  await card.getByRole('link', { name: 'Beckon' }).click()
  await expect(page).toHaveURL(/\/products\/beckon$/)
  await expect(page.getByRole('main').getByText('Coming soon', { exact: true })).toBeVisible()
  await expect(page.locator('#waitlist')).toBeVisible()
  await expect(page.getByRole('main').getByRole('link', { name: /^(Visit|Download)/ })).toHaveCount(
    0,
  )
})

test('language switch on a product page keeps the page', async ({ page }) => {
  await page.goto('/products/clokrix')
  await page.getByRole('link', { name: 'हिंदी', exact: true }).first().click()
  await expect(page).toHaveURL(/\/hi\/products\/clokrix$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi')
})

test('sitemap lists ready pages in both languages and robots keeps crawlers out', async ({
  request,
}) => {
  const sitemap = await (await request.get('/sitemap.xml')).text()
  expect(sitemap).toContain('<loc>http://localhost:3000/products</loc>')
  expect(sitemap).toContain('<loc>http://localhost:3000/hi/products</loc>')
  expect(sitemap).toContain('<loc>http://localhost:3000/products/clokrix</loc>')
  expect(sitemap).not.toContain('<loc>http://localhost:3000/hi/products/clokrix</loc>')
  const robots = await (await request.get('/robots.txt')).text()
  expect(robots).toMatch(/Disallow: \/admin/)
  expect(robots).toMatch(/Disallow: \/api\//)
})

test('feeds and the update endpoint answer', async ({ request }) => {
  for (const feed of ['/feeds/en.xml', '/feeds/hi.xml']) {
    const res = await request.get(feed)
    expect(res.status()).toBe(200)
    expect(res.headers()['content-type']).toContain('application/rss+xml')
  }
  const update = await request.get('/api/v1/updates/no-such-app/windows/x86_64/1.0.0')
  expect(update.status()).toBe(204)
})

for (const url of [
  '/',
  '/products',
  '/products/clokrix',
  '/products/sample-app/pricing',
  '/about',
  '/contact',
  '/services',
  '/careers',
  '/blog',
  '/legal/cookies',
  '/legal/privacy-requests',
]) {
  for (const path of [url, hi(url)]) {
    test(`axe: ${path}`, async ({ page }) => {
      await page.goto(path)
      await settle(page)
      const axe = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        // Radix NavigationMenu's empty focus proxy: aria-hidden on purpose, it only forwards focus.
        .exclude('nav li > span[aria-hidden="true"][tabindex="0"]:empty')
        .analyze()
      expect(
        axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
      ).toEqual([])
    })
  }
}
