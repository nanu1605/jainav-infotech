# Retention: how long data stays

The Privacy Policy states these periods. Change it whenever you change one, and bump its version.

## Settings → Retention settings (Owner)

A daily job (`cleanup`, 09:00 IST) applies them and tells Telegram how many records went, as counts only.

- **Leads and their CVs:** 24 months after a lead's **Last contact**, which is its first submission, a repeat sign-up, the last time staff saved it, or the last waitlist email it was sent. After replying to an old lead, save it. Only the Owner can enter an earlier date, and nobody a future one. A confirmed newsletter subscriber lapses the same way. A lead whose address has an open privacy request waits until it is closed. A newsletter sign-up nobody confirmed goes after 30 days.
- **Closed privacy requests:** 36 months, set on 2026-12-20; empty would keep them. Each goes that long after it was closed; only the Owner can enter an earlier closing date, and changing a closed one between Completed and Rejected restarts its clock. Open ones never go: to keep one longer for a live complaint, reopen it (it then shows as overdue in the daily reminder, and that address's leads wait too; close it once the complaint is decided). The Privacy Policy states the period: change both in the same sitting.
- **Orders and invoices:** off. **Turn this on only once the CA has confirmed the period in writing.** Then each day up to 200 orders go, with their invoices, credit notes and PDFs, once every date on them is older than the period: financial year 2026-27 goes on 1 April 2035 with eight years. Licenses stay and keep working, with no order on them. Invoice numbers are never reused. Replace the policy's "not an automatic job" line when you turn it on.

Deleted records can't be brought back from the admin. Backups keep them for about a year, and a restore brings them back until the next run deletes them again (leads and requests) or they are past the period anyway.

## Analytics (Umami)

Umami has no retention setting, so the `backup` container deletes old visitor data at 03:30 IST: `UMAMI_RETENTION_DAYS` in `/srv/jainav/.env`, 396 days (about 13 months), set on 2026-12-20; empty would keep everything. The script refuses fewer than 30 days, and Telegram hears. To change it:

```bash
sudoedit /srv/jainav/.env     # the line UMAMI_RETENTION_DAYS=396
sudo app-compose jainav up -d --force-recreate backup
sudo app-compose jainav exec backup prune-umami.sh   # run once now
```

Reports for dates older than that are empty. The Privacy Policy states the period: change both in the same sitting. A new Umami version can add a table that holds visitor data: when bumping the image, compare `prisma/schema.prisma` with `docker/backup/prune-umami.sh`. A table Umami drops makes the script fail, and Telegram hears about it.

## Server logs

The host's journal deletes a line once it is 366 to 373 days old: `MaxRetentionSec` in `docker/host/journald/zz-retention.conf`. To change it, edit that file and bring a new kit ([server.md §7](server.md#7-change-the-server-setup)). `docker/host/hostwatch` and `docker/host/install.sh` hold the same period or size limit, so change them too. The Privacy Policy states the period: change both in the same sitting.
