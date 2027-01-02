# Progress

Tasks from spec §20. Each phase ends with all checks green, a phase report, and approval before the next phase starts.

## Milestone A — Foundation

### Phase 0 — Setup and guardrails

- [x] Scaffold from `create-payload-app@3.90.2` (blank, Postgres) at the repository root. Payload 3.90.2; Next.js 16.3.8 (see decisions); Node 24.
- [x] Use the official `website` template as a reference (scaffolded outside the repo, not committed).
- [x] TypeScript strict, ESLint (`eslint .`), Prettier, Husky + lint-staged, commitlint.
- [x] Tokens pipeline: `brand.config.ts` → `pnpm tokens:build` → `tokens.css` + `tokens.generated.ts` with contrast checks; `globals.css` with `@custom-variant dark`, `@theme inline` and the default palette reset; `next-themes` (`data-theme`) without a flash.
- [x] `next-intl`: routing (§4.4), messages files, `proxy.ts` with the exclusions, `[locale]` layout that sets `lang`.
- [x] Fonts via `src/styles/fonts.ts` (Plus Jakarta Sans, Mukta).
- [x] `docker/compose.dev.yml` (Postgres) and `.env.example`.
- [x] Scripts: `check:tokens`, `check:i18n`; `SKIP_DB_AT_BUILD` handling.
- [x] GitHub Actions workflow for pull requests (with a Postgres service container).
- [x] `CLAUDE.md` (§3), `PROGRESS.md`, `docs/decisions.md`.

### Phase 1 — Content model and admin

- [x] Payload localization (`en`, `hi`, fallback on).
- [x] Collections: users (owner, editor, support; login lockout), media, installers, products, plans, releases, docs, services, pages, posts, changelog, testimonials, faqs, team, jobs, legalPages, shortLinks, leads, dataRequests, auditLog, dailyStats. Globals: siteSettings, navigation.
- [x] Page blocks (§8.2) and product blocks (§8.4) with localized inner text fields; product button fields and validation (§8.5); `hiStatus` (§6).
- [x] Release hooks: compute SHA-256 and size from the installer.
- [x] Access control (§9.3); GraphQL disabled; drafts on products, services, pages, posts, docs, jobs, legalPages, testimonials.
- [x] Plugins: SEO, redirects; R2 storage for media and installers (local disk in development).
- [x] Audit-log hooks; revalidation hooks for both locales (skipped when `req.context.disableRevalidate`).
- [x] Admin navigation groups; placeholder admin branding.
- [x] Idempotent seed script (sets `disableRevalidate`): settings with placeholders, navigation, pages, services, the products and plans in Appendix A, sample FAQs, legal drafts. English copy plus draft Hindi (`hiStatus = draft`).

### Phase 2 — Design system and motion

- [x] Components (§5.6) and motion primitives (word-based TextReveal; splits at whitespace, not `Intl.Segmenter`; see decisions).
- [x] Reduced-motion handling.
- [x] `/styleguide` (not in production).

## Milestone B — Company website live (Launch 1)

### Phase 3 — Public pages

- [x] Global layout: header + mega-menu, footer + legal block, announcement bar.
- [x] Home; Products hub (filters deferred until there are more than six products); product pages in both modes with every product block; button logic (§8.5); `/go/` redirects + counters; vanity redirects via the not-found handler (§8.6).
- [x] Live preview in both languages.
- [x] Hosted sub-pages: pricing (display only; buying disabled until `storeEnabled`), download, changelog, docs, support (FAQ + contact form, wired in Phase 4).
- [x] Download endpoints + counters and the Tauri update feed (§12.5).
- [x] Services (+ pillar pages), About, Contact (layout), Careers (+ JobPosting), Blog (+ RSS feeds), Changelog, Legal pages, 404 / 500 / maintenance.
- [x] SEO: metadata, canonical / hreflang / sitemap per §6, robots, JSON-LD; share images.

### Phase 4 — Forms, leads and notifications

- [x] `privateFiles` collection (private bucket, signed URLs).
- [x] All forms (§13) with Turnstile, rate limits, honeypot and consent records; newsletter double opt-in and one-click unsubscribe. (The privacy request form is live with the `privacy-requests` legal page since 2026-12-16.)
- [x] Resend + React Email templates (English / Hindi): auto-replies, internal notifications, newsletter confirmation.
- [x] Telegram alerts.
- [x] Leads admin views and CSV export; data-request handling.
- [x] WhatsApp button; scheduler link.

### Phase 5 — Signature animations and polish

- [x] Home hero gradient mesh; MenuMesh, VYRO and Baby hero animations; feature scroller; product card effects; micro-interactions.
- [x] Performance tuning.
- [x] About: founder section with Tanishq's photo, a quote and the bio (seeded).

### Phase 6 — Deploy and launch the company website

**Live since 2026-11-28:** `v1.0.9` has run on production since 2027-01-02 (`v1.0.8` from 2027-01-01, `v1.0.7` from 2026-12-31, `v1.0.6` from 2026-12-22, `v1.0.5` from 2026-12-21, `v1.0.4` from 2026-12-17, `v1.0.3` and `v1.0.2` on 2026-12-16, `v1.0.1` from 2026-12-15, `v1.0.0` before that), in English and Hindi (Hindi status Ready on the home, about and services pages, the four services, the three products and the six legal pages, live since 2026-12-16). The open items below remain before the phase report.

In the repository (done; rehearsed locally, see docs/runbooks/server.md#rehearsal):

- [x] Docker images (runner + tools); `compose.prod.yml` (app, app-staging, postgres, umami, backup); the shared edge Caddy in `docker/edge/`; the server kit in `docker/host/` (deploy, compose and config scripts, hostwatch, firewall) with tests in `tests/host/`; server shared with MenuMesh (docs/decisions.md, Phase 6).
- [x] Per-environment image builds; deploy workflow (staging on `main`, production on `v*` tags after approval, automatic rollback, smoke tests); `prodMigrations` on container start via `/api/v1/health`.
- [x] Sentry and Umami wired in (off until configured); Telegram alerts from the backup job.
- [x] Backups + restore runbook; restore test passed locally.
- [x] Logs kept for 366 to 373 days in the host's journal (since 2027-01-01, with Privacy Policy 1.3; 180 to 187 before); Caddy's logs and Sentry events filtered (docs/decisions.md).
- [x] Grievance Officer in site settings and the footer; `{{BLANKS}}` in site settings never print on a page, and legal pages holding one can't be published.
- [x] Security headers / CSP (§16); `pnpm audit` in CI; Dependabot.
- [x] VYRO release import (`pnpm import:release`); v0.3.0 verified (SHA-256 `0dacbbaa…25dd3`) and imported into dev as a draft. Unused since 2026-11-27: Clokrix downloads from its own site.
- [x] Runbooks: `docs/runbooks/` (launch, server, cloudflare, backups, monitoring).
- [x] Legal drafts in English and draft Hindi (`scripts/seed/legal/`), approved by the Owner on 2026-12-16; data map corrected against the code.

On the server and in accounts (needs Tanishq's inputs; order in docs/runbooks/launch.md):

- [x] Before going live (docs/decisions.md, "October advisories"): Node image 24.22.1 (done 2026-11-08). Payload 3.93.0 is in (2026-11-11). `v1.0.0` runs Node 24.22.3 and Payload 3.94.2.
- [x] Provision the Hostinger KVM 4 (docs/runbooks/server.md); firewall to Cloudflare's ranges (docs/runbooks/edge.md); Web Console login checked before hardening. Bought 2026-11-11 and set up through `install.sh` (server.md §1); the tunnel and the hardening on 2026-11-12.
- [x] Authenticated origin pulls on Jainav's zone, with the zone's own CA: on at Cloudflare on 2026-11-24, required by Caddy since 2026-11-25, and the leak test passed (docs/runbooks/edge.md §3 and §6).
- [x] Authenticated origin pulls on every other app's zone, with that app's own CA: on the second app's zone, checked at Cloudflare on 2026-11-29 (Zone-level on, Global off). A later app needs them before its first container runs (docs/runbooks/edge.md §5).
- [x] Cloudflare: DNS, SSL Full (strict), Origin CA certificate, WAF skip rule, Bot Fight Mode off, Access on `/admin*` and `/api/users/*`; R2 buckets + custom domains. The zone moved from GoDaddy on 2026-11-11 (nameservers only; the registration and the mailbox stay at GoDaddy, and its mail records came over). The apex, `www` and `status` records came on 2026-11-28, and Email Address Obfuscation is off (docs/runbooks/cloudflare.md).
- [x] GitHub environments, secrets, production reviewer, `DEPLOY_ENABLED`; staging and production live. Staging since 2026-11-16, production since 2026-11-28 (`v1.0.0`).
- [x] Sentry project, Umami website, HetrixTools monitors, heartbeats and status page; an uptime alert arrives. By email, not Telegram: HetrixTools' free plan alerts only by email, and Tanishq chose that over a paid plan on 2026-11-29 (docs/decisions.md, "HetrixTools alerts by email"). The website monitors' test alert on 2026-11-28 arrived. The two website monitors and the status page since 2026-11-28 (docs/runbooks/monitoring.md).
- [x] A real restore test on the server: passed on 2026-11-29 with the first production backup (2026-11-28T2100Z), both databases and the settings archive (docs/runbooks/backups.md, "Monthly restore test").
- [x] SPF / DKIM / DMARC; mail-tester ≥ 9/10. Our DMARC record replaced GoDaddy's on 2026-11-28, and the first production mail scored 10/10. It moved to `p=quarantine` on 2026-12-11.
- [x] Legal review (docs/decisions.md, "Legal drafts"): blanks filled, then the Owner publishes every legal page (§8.13; the seed has had no EULA since 2026-11-27). Final content check. The company blanks and the refund window (7 days) were filled on 2026-11-26; on 2026-12-16 the Owner approved the revised texts, which leave no blank (docs/decisions.md, "Legal pages approved"). Staging's and production's drafts hold the approved texts since 2026-12-16 (`pnpm seed:legal-refresh`; production with `v1.0.3`). The Owner published all six on 2026-12-16 (version 1.0, effective that day); the same day the Owner marked their Hindi status Ready and set the Terms version in Commerce settings to match.
- [x] Clokrix (formerly VYRO) download: done by linking to the Clokrix site's download, `https://clokrix.jainavinfotech.in/download`, which always serves the newest build; nothing is imported (2026-11-27, docs/decisions.md "Clokrix sells on its own site").
- [x] Staging's Clokrix updated to the new seed (Tanishq, 2026-11-27, with the steps in docs/decisions.md, "Clokrix sells on its own site"): `/products/clokrix` shows Visit Clokrix, Buy Pro and Download, `/clokrix`, `/vyro` and `/products/vyro` redirect to it, `/go/clokrix` opens the Clokrix site, and Custom software & SaaS lists Clokrix again.
- [x] From the Clokrix team (2026-11-27, for version 2.5.5): the version-0.2 CPU figure is gone, motherboard sensors cover boards with Nuvoton or ITE chips, fan and pump control stays on the MSI B650M GAMING PLUS WIFI, and setup installs PawnIO and PresentMon. The seed's page now groups its features into Free and Pro (docs/decisions.md, "Clokrix sells on its own site").
- [x] Staging's Clokrix page updated to that copy (Tanishq, 2026-11-29, with the steps in docs/decisions.md, "Clokrix sells on its own site"): the product and its three redirects were deleted and the seed recreated all four ("4 created, 23 already present"), then Clokrix was published and Custom software & SaaS lists it again. Production's first seed has it already.
- [x] The nine old shared address columns (products, product versions, secondary links and short links) dropped in production by the hand-written migration `20261214_220217_drop_shared_link_urls`, with `v1.0.2` on 2026-12-16; it ran at the app's start in 27 ms (docs/decisions.md, "Per-language link addresses"). v1.0.1 carried `20261214_090916_localized_link_urls` to production on 2026-12-15, and the migration merged after that; staging dropped the columns with the merge. A rollback from v1.0.2 goes to v1.0.1, which never reads them.
- [x] MenuMesh's page filled with the copy MenuMesh approved on 2026-12-14, live, with its demo, trial and pricing links and Hindi links to its Hindi pages (docs/decisions.md, "MenuMesh is live"). The seed has it; staging and production were edited by hand in both languages and published on 2026-12-15 (staging at 02:35 IST, production at 03:06 IST, after v1.0.1), and both were checked against the seed.
- [x] Clokrix's page for Windows and Mac, with the monthly plans of 2026-12-23, the new Windows features and six screenshots (docs/decisions.md, "Clokrix for Mac and by the month"). The seed has it, and production was edited in the admin and published on 2026-12-23 at 04:24 IST: both languages match the seed. Staging was edited the same way at 10:18 IST.
- [x] Beckon on the site with the "Coming soon" tag, in both languages (docs/decisions.md, "Beckon, coming soon"). The seed has it, and production was filled in the admin and published on 2026-12-31 at 16:55 IST. Staging was filled the same way at 17:09 IST.
- [x] Baby, discontinued, taken off production on 2026-12-31 at 19:16 IST; Beckon has its place on the home page and in the texts (docs/decisions.md, "Baby is discontinued"). Terms 1.1 and Privacy Policy 1.2 followed at 19:19 IST, and the newsletter text, the site description and the confirmation email with `v1.0.8` on 2027-01-01. The seed matches.
- [x] The same in staging's content, with Terms 1.1 and Privacy Policy 1.2, on 2027-01-01 at 13:40 IST.
- [x] MenuMesh's and Clokrix's own logos on the product cards and in the menus, on production since 2027-01-01 at 13:03 IST (docs/decisions.md, "Product logos").
- [x] The same two logos in staging's content, on 2027-01-01 at 13:40 IST. Clokrix's full icon replaced its small-size one the same day, on production at 14:23 IST and on staging at 14:34 IST.
- [x] Staging's six legal pages carry production's text, versions and dates since 2027-01-01 (Cookies and Privacy requests were the last, from 0.1 to 1.0).
- [x] Lighthouse on the production URLs (§15); LCP is judged only there. On 2026-11-28: 100 in all four categories on `/`, `/products`, `/products/clokrix` and `/products/baby`, LCP 1.1–1.2 s, CLS 0. Locally `pnpm lhci` serves HTTP/1.1, reads LCP above 2.5 s and only warns on it; over HTTP/2 the four pages are under it (docs/decisions.md, "LCP budget").

## Milestone C — Store live (Launch 2): on hold

**On hold since 2026-11-27.** Clokrix is sold, licensed, downloaded and updated on its own site, so this site's store has no product to sell (docs/decisions.md, "Clokrix sells on its own site"). The store, licensing and refund code stays, and `pnpm seed:store`'s Sample App keeps it tested locally and in e2e. The items stay for a product sold here later; the ones written for Clokrix say that they no longer apply.

### Phase 7 — Accounts, checkout and invoices (Razorpay test mode)

In the repository (done; tested locally against the stand-in gateway, see docs/decisions.md):

- [x] First: `docs/licensing-api.md` (§12.4), so VYRO app work can start in parallel. The app work no longer applies: Clokrix licenses on its own site (2026-11-27); the contract stays for products sold here.
- [x] `customers`, `otpChallenges`, `customerSessions`; email-code sign-in and sessions (§11.2); account pages (overview, orders & invoices, settings with account deletion); `customer` on `dataRequests`.
- [x] `orders`, `invoices`, `invoiceCounters`, `webhookEvents`, `coupons`; `commerceSettings`.
- [x] Checkout flow (§11.3): acceptance checkbox, verify, webhook, fulfilment transaction, post-commit jobs, paid-twice flagging, reconciliation job, success / failure pages; a local stand-in for Razorpay while no keys are set.
- [x] Tax engine, invoice numbering and PDF (§11.4); OTP and order-confirmation emails in English and Hindi (§11.7).
- [x] Refund and dispute events recorded on the order (effects in Phase 9).

With Tanishq's inputs (steps in docs/runbooks/store.md):

- [ ] Razorpay test keys and webhook on staging; a test-mode purchase end to end, including the webhook; CSP checked in the browser. Buying Clokrix Pro no longer applies: the test purchase needs a hosted product with a paid plan on staging (none yet). Locally the Sample App covers it (`/checkout/sample-app/pro`).
- [ ] From the CA: export treatment, invoice prefix and format, signature line, how long orders and invoices are kept. GST and the SAC code came on 2026-12-11: 18% on every sale, SAC 998313. The Clokrix plans and prices (decided 2026-11-26) no longer apply: Clokrix Pro is sold on its own site (2026-11-27).

### Phase 8 — Licensing

In the repository (done; tested locally with development keys, see docs/decisions.md):

- [x] `licenses`, `activations`, `trials`.
- [x] Key generation, normalization and storage; licensing API (§12.4); JWT signing + JWKS; grace re-issue.
- [x] Fulfilment creates real licenses; the license key goes into the order email; new-device email.
- [x] Account: Licenses page with device deactivation; Downloads page.
- [x] Complimentary license issuing (the admin's Create form); `license-test-client`; `gen:licensing-keys`.

With Tanishq's inputs (steps in docs/runbooks/licensing.md):

- [ ] Licensing keys generated and installed on staging and production, once a product sold here needs them. The public key embedded in Clokrix no longer applies: Clokrix embeds its own (2026-11-27).
- [ ] Confirm the activation limit (2), monthly deactivations (3), trial length (14 days) and updates policy (12 months, builds in that window stay Pro), for a product sold here. For Clokrix this no longer applies: the app sets its own terms (one PC at a time, a 7-day trial, every update; 2026-11-27).
- [ ] The test client run against staging, once a product sold here is there. Against Clokrix it no longer applies; locally it runs against the Sample App (its default product).

### Phase 9 — Store operations

In the repository (done; tested locally with the stand-in gateway, see docs/decisions.md):

- [x] Refunds (Owner endpoint) and the `refund.processed` path: credit notes, license revocation, emails; `refund.failed` alerts.
- [x] Disputes: order `disputed`, license suspended, alert.
- [x] Resend license email; re-render invoice PDF; one-click refund for paid-twice orders.
- [x] Monthly CA report (invoices + credit notes + SAC summary); leads report. CSV only (XLSX needs a new dependency).
- [x] "Email this waitlist" (consented leads only).
- [x] Simple insights: `dailyStats` views + Umami link.

With Tanishq's inputs (steps in docs/runbooks/store.md):

- [ ] A test-mode refund from the admin and from Razorpay's dashboard on staging; the dispute and paid-twice paths if Razorpay's test mode can raise them. Waits for a product to buy on staging (none yet; Clokrix's purchase no longer applies).
- [ ] From the CA: the credit note layout and the CA report's columns (CSV or XLSX, rate-wise or B2B/B2C splits). The refund window is set: 7 days (2026-11-26), for this site's sales; the Clokrix site refunds its own within 3 days, or 14 in the EU and the UK (2026-12-23; 14 days everywhere until then).

### Before the store opens: the store against the legal drafts

In the repository (done; see docs/decisions.md, "The store against the legal drafts"):

- [x] Checkout links the refund and delivery pages and refuses orders until its legal pages are live; copy matches the code in both languages.
- [x] Privacy requests: ticket numbers, due dates staff can correct, daily reminders, nomination.
- [x] The Owner's Delete account on a customer; unconfirmed newsletter sign-ups no longer count as consenting.
- [x] Retention: a lead's last contact and a purge of leads and CVs; settings for closed privacy requests, orders and invoices (off) and Umami data (off).
- [x] Alerts for two paid orders for one plan; emails for a failed refund and a reinstated license; a dispute's end clears Disputed; the CA report lists lost disputes.

With inputs (steps in docs/runbooks/retention.md):

- [x] Periods for closed privacy requests (36 months after closing) and for analytics (396 days), set on 2026-12-20 with Privacy Policy 1.1.
- [ ] From the CA: the period for orders and invoices, then turn on their removal; how a lost chargeback is recorded.

### Phase 10 — Store go-live

- [ ] Switch to Razorpay live keys (after activation).
- [ ] A real purchase with a small amount, then a refund.
- [ ] Owner publishes the final Terms, Refunds, Shipping and the product's EULA (the checkout refuses orders until all four are live). The Clokrix EULA no longer applies: it left the seed on 2026-11-27.
- [ ] Production smoke tests; set `storeEnabled = true`.

Input still missing: a product to sell here. The signed Clokrix build that uses the licensing API no longer applies (2026-11-27): Clokrix (2.5.4 and later) licenses with its own `CLKX-` keys on its own site. Its installer is not Authenticode-signed, so SmartScreen warns on a fresh install.

## Milestone D — Growth (Phase 11+; order agreed after Launch 2)

- [ ] Admin: custom dashboard; support tickets; Translator role + Translations view + "Draft Hindi with AI"; TOTP 2FA.
- [ ] Look and feel: WebGL home hero; GSAP sequences if needed.
- [ ] Store: Google sign-in; subscriptions (if chosen); international payments (if enabled); volume licenses and quantity > 1. (Update-feed eligibility via Bearer token no longer applies to Clokrix: it updates from its own site, with every update for Pro; docs/decisions.md "Clokrix sells on its own site".)
- [x] Baby: shared commerce API + cross-domain sign-in for Baby's website. No longer applies: Baby is discontinued (2026-12-31).
- [ ] Growth: AI assistant, MenuMesh live demo, Clokrix browser teaser, creator / affiliate program, verified-buyer reviews, comparison pages, site search, public roadmap, case studies, press kit, partner program, Startup India / Udyam badges.

## Anytime — Brand swap

- [x] Follow spec Appendix B when the logo arrives (2026-11-07: the logo mark from the designer's SVG, an ink and champagne palette, favicons and app icons, share image, email header and admin branding; no brand fonts were given).
