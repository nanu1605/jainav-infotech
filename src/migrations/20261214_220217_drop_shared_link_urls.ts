import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * The contract step of 20261214_090916_localized_link_urls (docs/decisions.md, "Per-language link
 * addresses"): drops the nine shared address columns it kept for a rollback to v1.0.0. Their values
 * are in the locale tables, the Payload schema no longer lists them, and the code neither reads nor
 * writes them. v1.0.1 carried the expand step to production on 2026-12-15, so a rollback from this
 * release goes to code that never reads them. No index, constraint or default uses them.
 *
 * Written by hand, with no snapshot: the newest snapshot already lacks the columns, so
 * migrate:create finds no schema change. IF EXISTS, because pnpm dev's schema push may already have
 * dropped them from a local database.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "products_secondary_links" DROP COLUMN IF EXISTS "url";
  ALTER TABLE "products" DROP COLUMN IF EXISTS "external_url";
  ALTER TABLE "products" DROP COLUMN IF EXISTS "primary_button_url";
  ALTER TABLE "products" DROP COLUMN IF EXISTS "secondary_button_url";
  ALTER TABLE "_products_v_version_secondary_links" DROP COLUMN IF EXISTS "url";
  ALTER TABLE "_products_v" DROP COLUMN IF EXISTS "version_external_url";
  ALTER TABLE "_products_v" DROP COLUMN IF EXISTS "version_primary_button_url";
  ALTER TABLE "_products_v" DROP COLUMN IF EXISTS "version_secondary_button_url";
  ALTER TABLE "short_links" DROP COLUMN IF EXISTS "destination";`)
}

/**
 * Adds the nine columns back as nullable varchar, empty: the addresses stay in the locale tables. A
 * rollback past 20261214_090916_localized_link_urls runs that migration's down next, which fills
 * them from the English locale rows and makes short_links.destination NOT NULL again.
 */
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "products_secondary_links" ADD COLUMN IF NOT EXISTS "url" varchar;
  ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "external_url" varchar;
  ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "primary_button_url" varchar;
  ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "secondary_button_url" varchar;
  ALTER TABLE "_products_v_version_secondary_links" ADD COLUMN IF NOT EXISTS "url" varchar;
  ALTER TABLE "_products_v" ADD COLUMN IF NOT EXISTS "version_external_url" varchar;
  ALTER TABLE "_products_v" ADD COLUMN IF NOT EXISTS "version_primary_button_url" varchar;
  ALTER TABLE "_products_v" ADD COLUMN IF NOT EXISTS "version_secondary_button_url" varchar;
  ALTER TABLE "short_links" ADD COLUMN IF NOT EXISTS "destination" varchar;`)
}
