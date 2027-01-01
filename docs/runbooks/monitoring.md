# Monitoring: uptime, errors, analytics, alerts

## Uptime, heartbeats and status page

Monitoring that matters must run outside the VPS. The tool is HetrixTools (its free tier has
heartbeats and status pages; a deviation from spec §18.4's UptimeRobot or Better Stack, recorded
in [decisions](../decisions.md)). Its free tier alerts by email only (see Alerts below). If a
limit of the free tier gets in the way, healthchecks.io takes over the heartbeats.

- Uptime monitors, every minute from every location, with HTTP method GET (a keyword check reads
  the body), on the heartbeats' contact list (see Alerts below). The first two have been running
  since 2026-11-28:
  - "Jainav website", `https://jainavinfotech.in/`: HTTP 200.
  - "Jainav health", `https://jainavinfotech.in/api/v1/health`: HTTP 200 with the keyword
    `"ok":true`. The app and its database answer.
  - From Phase 8, once the licensing keys are installed (since 2026-11-27 they wait for a product
    sold here): `https://jainavinfotech.in/api/v1/licensing/health`: HTTP 200 with `"ok":true`.
    The licensing keys are set and the database answers ([licensing.md](licensing.md)).
  - Staging, every 15 minutes, where its basic auth allows.
  - The site's update feed is not monitored.
- Heartbeat monitors (the job pings a URL; the monitor alerts when a ping is missing):
  - the backup job: 26 hours ([backups.md](backups.md#the-heartbeat)), URL in `.env` as
    `BACKUP_HEARTBEAT_URL`;
  - `hostwatch`: it pings after every 5-minute run, 15 minutes of grace, URL in
    `/etc/hostwatch.env` as `HEARTBEAT_URL`. This one also catches a server that is down or
    unable to reach Telegram, because the ping stops in both cases.
- Alerts: on the free plan HetrixTools alerts only by email, to the account's own address.
  Adding another email contact fails with "Free accounts can only notify their own email
  address", and Telegram and the other channels need a paid plan. So HetrixTools' uptime and
  heartbeat alerts reach that address; the website monitors' first test alert did, on
  2026-11-28. hostwatch, the site and the backup job send their own alerts to Telegram.

  Email is the channel for HetrixTools' alerts, a deviation from the spec's Telegram (spec §18.4
  and Launch 1's done-when; [decisions](../decisions.md), "HetrixTools alerts by email"), and a
  test alert must reach that address. The heartbeats' contact list still holds the Telegram
  integration made on 2026-11-13, so a paid plan would need only a re-test
  ([HetrixTools' guide](https://docs.hetrixtools.com/telegram-integration-group-notifications/)).

- Status page on `status.jainavinfotech.in` (since 2026-11-28), in this order:
  1. the DNS record: `status`, a `CNAME` to `reports.hetrixtools.com`, DNS only
     ([cloudflare.md](cloudflare.md#dns));
  2. at HetrixTools, the user menu → White Label Settings → Add White Label Domain (the free
     plan's partial white label allows three domains). HetrixTools gets the domain's Let's
     Encrypt certificate and renews it;
  3. on the status page, its Actions menu → make it the White Label landing page. Until then the
     domain's root shows HetrixTools' "Default White Label Report Not Found" page.

  It shows the two website monitors and no heartbeat.

## Hostwatch

`hostwatch` runs on the server as root: `hostwatch.timer` every 5 minutes and
`hostwatch-daily.timer` at 23:00 UTC (04:30 IST). Its bot is the server's own and its messages
begin `[server]`; the site's and the backup job's begin `[jainav]`, and every app on the server has
its own bot, so one chat shows who spoke. It sends a problem once, repeats it every 6 hours while
it lasts, and sends a "resolved" line when it has been clear for a while. The timers are enabled by
hand ([server.md §3](server.md#3-first-start)); the daily run alerts when one is off. The token,
chat id and heartbeat URL are in `/etc/hostwatch.env` (root, mode 0600; it warns otherwise),
filled as in [server.md §2](server.md#2-put-the-files-in-place). `hostwatch check` never reads
that file, so only a message that arrives proves the token and the chat id:

```bash
sudo hostwatch check            # the 5-minute checks, printed: no alerts, nothing saved
sudo hostwatch daily            # the daily report, sent now
sudo hostwatch alert 'a test'   # one message to the chat; prints "hostwatch: sent"
```

Every 5 minutes:

- **disk:** `/` at 80% used (warning) or 90% (critical). `docker system df` shows what holds it.
- **memory, swap:** `MemAvailable` under 1.5 GiB for 3 runs in a row; more than 2 GiB of swap in
  use. Something is bigger than its limit predicts: read the daily report's peaks.
- **oom:** the kernel killed a process; the message names the container.
- **cpu:** busy above 55% of the vCPUs for 30 minutes, close to what the plan sustains.
- **throttled:** CPU steal above 10% for two runs: the hypervisor is holding CPU back. It ends once
  steal stays under 5% for 30 minutes. The flag, `/run/hostwatch/throttled`, is one line,
  `<since> steal=<n>% cause=<host|credits>`, with a copy in `/var/lib/hostwatch`, so a reboot
  doesn't end it either: if `hostwatch` itself has stopped, start its timer again, or remove both
  by hand with `sudo rm -f /run/hostwatch/throttled /var/lib/hostwatch/throttled`. Every run
  records the cause again, and the alert gives the server's own load beside the steal:
  - `cause=credits`, critical: the server was above 55% busy for 30 minutes (the cpu alert) less
    than 24 hours ago; `/var/lib/hostwatch/cpu-busy-last` holds when, in epoch seconds (a time in
    the future counts, and a run brings it back to now). The plan sustains 60% of the vCPUs and
    bursts above it for about 3 hours on CPU credits; once they are spent it can hold the server
    as low as 20%, well under 55%, so such load up to a day back still counts. Stop busy staging
    work. Staging deploys of every app on the server (they share `app-deploy`) are refused and
    restore tests don't start; production deploys still run.
  - `cause=host`, a warning: no such 30 minutes in the last 24 hours, so the host itself is short
    of CPU (other tenants). If it lasts for hours, ask the provider. Staging deploys and restore
    tests still run. A day of light load refills the credits, so credits turns into host 24 hours
    after the last such 30 minutes. A critical alert then goes on as a warning, sent at once as
    "still: …", with its durations and the later "resolved" counted from the alert's start (the
    throttling's, or an earlier episode's whose "resolved" Telegram refused); new heavy load turns
    host into credits, sent at once too.
  - No cause: a flag an older `hostwatch` set. It counts as credits until the next run with a CPU
    rate records one; if that cause is host, its critical alert goes on as a warning.
  - Neither file could be written as the flag was set (the journal says why): a critical alert
    says so, and staging deploys are not refused. Files already there that can't be rewritten keep
    their old cause, which `app-deploy` and the alert still go by; only the journal says so.
- **unhealthy, restarts:** a container is `unhealthy`, or restarted since the last run.
- **tunnel:** `cloudflared` is not active, or holds no connection to Cloudflare: no SSH and no
  deploys, though the sites keep working.
- **tunnel token:** `cloudflared` would not start after a restart or reboot: its unit is not
  enabled, or the token file it reads is missing or empty. It may run now, but after a reboot the
  server has no SSH. Restore the file as in [server.md §1](server.md#1-provision-the-vps) step 9.
- **limits, limitsum:** a running container has no memory or CPU limit, or the sum of the limits
  plus 1.5 GiB for the host no longer fits in RAM. App-apply's throwaway check containers are
  skipped.
- **ports, listeners:** a container other than `edge-caddy-1` publishes a port, or it publishes
  more than `443/tcp`, or something listens on TCP beyond loopback.
- **firewall:** `cf-ranges verify` fails, or the INPUT policies are not DROP
  ([edge.md §4](edge.md#4-cloudflares-ranges-and-the-origin-firewall)).
- **networks:** an edge network holds anything but Caddy and its own app's containers
  ([edge.md §1](edge.md#1-how-the-edge-works)).
- **ntp, envfile, breakglass:** `timedatectl` does not say the clock is synchronised (asked at
  least hourly, and on every run while `systemd-timesyncd`'s file is missing, over an hour old or
  dated in the future, or the last answer was not yes); `/etc/hostwatch.env` is not root-only; a bootstrap or break-glass file is
  still there after hardening ([server.md §9](server.md#9-break-glass)).

Daily it reports in one quiet message, and judges what is wrong:

- **suppressed:** journald dropped lines to its rate limit.
- **journal, lines:** the journal's size against the 373-day projection, and each project's
  lines a day against its `LOG_LINE_BUDGET` ([Logs](#logs)).
- **reboot:** a package update needs a reboot, which unattended upgrades never do by themselves.
  Validate the edge, then reboot between 01:00 and 07:00 IST, outside the backups. Everything is
  offline for about three minutes (docs/decisions.md, "Restart for a kernel update").
- **peaks, layers:** each container's `memory.peak` (it includes page cache) beside the day's
  largest heap, and the largest writable layers.
- **images:** it prunes dangling images, and third-party images that no installed compose file
  names. An image pinned by digest is listed with a `<none>` tag; it goes as `repo@digest` unless
  a compose file names that digest, and a tag that goes takes its digest reference along.
- **redact:** an app's conf sets `LOG_REDACT=1` but its file in `log-redact.d` is missing
  ([edge.md §7](edge.md#7-log-redaction-for-other-apps)).
- **recipients:** an app's `BACKUP_RECIPIENT` (conf) and `BACKUP_AGE_RECIPIENT` (`.env`) name
  different keys.
- **timers:** an expected timer is not enabled.
- **edge-validate:** the live Caddy config no longer validates.
- **certs:** a certificate under `/srv/edge/certs/<app>/` expires within 60 days (critical within
  14): the Origin CA certificate, and the CA (`aop-ca.pem`) and client certificate
  (`aop-client.pem`) of authenticated origin pulls.
- **cloudflared:** its version is nearly a year old; Cloudflare supports one for a year.

If Telegram refuses a message (token revoked, bot removed from the chat), `hostwatch` keeps
`/var/lib/hostwatch/tg-failed`, stops pinging the heartbeat so that the heartbeat monitor alerts
through its own channel, and tries again every run. One-off alerts from other scripts wait and are
sent once Telegram answers. Fix the token or chat id in `/etc/hostwatch.env`. Long messages are
split into numbered parts.

## Telegram alerts from the site

Phase 4 sends a Telegram alert for every new lead except newsletter sign-ups. The backup job alerts on failure. Both need
`TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`: the bot from @BotFather, the chat id from
`https://api.telegram.org/bot<token>/getUpdates` after messaging the bot.

## Privacy requests and grievances

Every request gets a ticket number, a due date one month away (Answer by) and, for a grievance, 48 hours to be acknowledged. The automatic email is the acknowledgement: it retries for about 15 minutes, then a Telegram alert names the job. At 09:30 IST a reminder lists open requests that aren't acknowledged, are due within 7 days or are overdue, on Telegram and to the privacy inbox, every day until they are closed.

- If the automatic email failed, reply by hand with the ticket number, then fill in **Acknowledged at**.
- The Grievance Officer's first reply to a grievance includes a copy of the complaint as recorded. The automatic email doesn't carry it.
- Enter a complaint that arrives by phone, email, WhatsApp or the contact form through the form, with the person's email address, so it gets a ticket and due dates. Correct the dates if it arrived earlier.

## Sentry (errors)

- Create a Sentry project (platform Next.js). Its DSN goes in two places:
  - `SENTRY_DSN` in production.env and staging.env, for server errors;
  - the repository variables `STAGING_SENTRY_DSN` and `PRODUCTION_SENTRY_DSN`, for browser
    errors (baked in as `NEXT_PUBLIC_SENTRY_DSN`, so redeploy afterwards).
- Project settings → Security & Privacy:
  - turn on _Prevent Storing of IP Addresses_;
  - keep _Data Scrubber_ and _Use Default Scrubbers_ on.

  The app already sends no cookies, headers other than user-agent, bodies, query strings, user
  fields, spans or console lines, and browsers send no session records. It filters the Telegram
  bot token, Payload's password reset token, database values, email addresses and phone numbers
  from text (`src/lib/sentry.ts`, `src/lib/scrub.ts`). Don't set `SENTRY_TRACES_SAMPLE_RATE`: it
  turns on spans, which skip these filters.

- Events say `staging` or `production`, from the site URL.
- Until the first event arrives, the project page shows Sentry's "Get Started" page. Don't run the
  `npx @sentry/wizard` it offers: it rewrites the hand-made setup (`src/lib/sentry.ts`,
  `src/instrumentation.ts`, `src/instrumentation-client.ts`) and is an unpinned download. The
  Sessions, Releases and Apdex cards with "Start Setup" stay empty by design: the app sends
  errors only, with no sessions, no release and no tracing.
- Browsers send their reports to the site's own `/api/v1/relay`, which passes them on to Sentry,
  so ad blockers don't stop them ([decisions](../decisions.md), "Sentry relay"). The relay accepts
  only the DSN the build carries: after changing `STAGING_SENTRY_DSN` or `PRODUCTION_SENTRY_DSN`,
  redeploy. Server errors go to Sentry directly.
- Test after the first deploy and after any change to Sentry or the relay, with an ad blocker
  **on** (uBlock Origin, or the browser's own tracker blocking):
  1. Open the site; on staging, sign in to its basic auth first. Wait about 10 seconds: the SDK
     loads once the page is idle.
  2. In the console, run `setTimeout(() => { throw new Error('relay test') })`.
  3. The Network tab shows `POST /api/v1/relay` answered 200, and no request to `sentry.io`.
     Within a minute the error is an issue in Sentry, with the right environment.

  Do it on staging, then on production after its deploy. On staging, a 401 means the browser
  didn't send its login with the request: add `/api/v1/relay` to the basic-auth exceptions in
  `docker/edge/config/sites/jainav.caddy` and apply it (`sudo app-apply jainav site …`,
  [edge.md §2](edge.md#2-site-files-and-their-checks)). 403: the page's origin isn't the site URL,
  or the SDK's DSN isn't the build's. 404: the build carries no DSN. 429: the relay's limit of 30
  requests per IP in 10 minutes. 502 or 504: the server couldn't reach Sentry, or Sentry took over
  5 seconds (the app logs `relay: forward failed:` with the error code). 500: the relay itself
  failed, e.g. the rate limit's database (logged as `relay: failed:`). 400: the report's first
  line names no DSN. 413: the report is over 256 KiB.

- Browser stack traces stay minified until source maps are uploaded. That needs
  `withSentryConfig` and a `SENTRY_AUTH_TOKEN`, which aren't set up yet.
- The browser SDK loads after the page is idle, so errors thrown before that are not reported.
- Alerts: Sentry → Alerts, email the Owner on new issues.

## Logs

Every long-running service logs to the host's journal, so a deploy keeps the old container's
lines. A line stays at least 366 days and at most 373 ([decisions](../decisions.md), "Logs are
kept").

```bash
journalctl CONTAINER_NAME=jainav-app-1 --since 2026-11-01 --until 2026-11-02   # or jainav-umami-1…
journalctl CONTAINER_NAME=edge-caddy-1 --since today          # the edge: every app's access lines
journalctl COM_DOCKER_COMPOSE_PROJECT=jainav --since today     # a whole compose project
journalctl -t sshd --since yesterday
```

Once a month, with the restore test, check that no size limit is what deletes lines:

```bash
journalctl --disk-usage             # well under SystemMaxUse (48G)
journalctl -o short-iso | head -1   # the oldest line: at least 366 days old, or the server's age if less
df -h /var/log/journal              # Avail above 5% of Size (4G at most) plus what the journal can still grow to 48G
```

If Avail is below that, free the disk: `docker system df` shows what holds it. Deploys already trim
the app and tools images, so look at the Postgres volume ([retention.md](retention.md#analytics-umami)),
retired Umami or Caddy images and build cache. Below it journald deletes its oldest files at any
usage, with no message, and raising its limits does nothing. Otherwise, if the oldest line is younger
than that, or usage nears the limit, raise `SystemMaxUse` and `SystemMaxFiles`
([server.md §7](server.md#7-change-the-server-setup)) while the disk has room. Left alone, the privacy
policy's period stops being true.

The edge's `edge-caddy-1` logs every request of every app, without request headers, the visitor's address or the query
string, and nothing from its admin API, which the healthcheck reads every 30 seconds. Each line
names the zone's client certificate from authenticated origin pulls (Cloudflare's, the same on
every line). A connection Caddy refuses for want of that certificate is logged only at debug
level, so it adds no lines ([edge.md §3](edge.md#3-certificates-and-authenticated-origin-pulls)). `hostwatch`
counts each project's lines a day against its
`LOG_LINE_BUDGET` (30000 when the app's conf in `/etc/apps` sets none; Jainav 30000, the edge 10000)
and alerts when one is over, because a journal that outgrows its budgets drops lines before the
retention period is up. The edge's count, "edge+host", also holds every line from outside a
container: about 2,700 on a quiet day, mostly the 5-minute hostwatch timer, sysstat, cron and
Hostinger's guest agent ([decisions](../decisions.md)). Quiet a noisy success path in the Caddyfile
rather than raising a budget.

## Umami (analytics)

Umami runs on the VPS at `https://analytics.jainavinfotech.in`. It is cookie-free, so the site has no
cookie banner.

1. Umami's default login (`admin` / `umami`) is changed right after Umami first starts, before
   the `analytics` DNS record exists ([server.md §3](server.md#3-first-start)). Check that
   `https://analytics.jainavinfotech.in/login` refuses `admin` / `umami`; if it doesn't, change
   the password at once.
2. Settings → Websites → Add `jainavinfotech.in`. Copy its website ID into the repository variable
   `PRODUCTION_UMAMI_WEBSITE_ID`, and set `PRODUCTION_UMAMI_URL` to
   `https://analytics.jainavinfotech.in`. Leave the `STAGING_UMAMI_*` ones empty, so tests don't count.
   Redeploy.
3. Events (spec §17):
   - `cta_click`, `chip_click` and `download` come from `data-umami-event` attributes on
     wrapper elements;
   - `form_submit`, `language_switch` and `theme_switch` come from `src/lib/analytics.ts`;
   - `checkout_start` arrives in Phase 7.

The numbers of record for `/go/` clicks and downloads are the server-side counters in
`dailyStats`, not Umami.
