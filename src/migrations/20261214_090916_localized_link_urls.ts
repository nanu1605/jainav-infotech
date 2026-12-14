import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Link addresses become per language (docs/decisions.md, "Per-language link addresses"): a
 * product's external URL, its buttons' demo URLs, its secondary links' URLs and every short link's
 * destination move from the shared tables to the locale tables. Every existing value is copied into
 * the default language's ('en') row, inserting the row where there is none. Hindi starts empty, so
 * it falls back to the English address.
 *
 * Expand now, contract a release later (docs/runbooks/server.md §5): a rollback doesn't undo this
 * migration, and the previous release reads the nine shared columns in every product and short link
 * query. So they stay, with the values they hold now. This release's code neither reads nor writes
 * them, and its Payload schema doesn't list them. One change: this release creates short links
 * without the shared destination, so that column may now be NULL. A hand-written migration in a
 * later release drops the nine columns.
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "short_links_locales" (
  	"destination" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );

  ALTER TABLE "products_secondary_links_locales" ADD COLUMN "url" varchar;
  ALTER TABLE "products_locales" ADD COLUMN "external_url" varchar;
  ALTER TABLE "products_locales" ADD COLUMN "primary_button_url" varchar;
  ALTER TABLE "products_locales" ADD COLUMN "secondary_button_url" varchar;
  ALTER TABLE "_products_v_version_secondary_links_locales" ADD COLUMN "url" varchar;
  ALTER TABLE "_products_v_locales" ADD COLUMN "version_external_url" varchar;
  ALTER TABLE "_products_v_locales" ADD COLUMN "version_primary_button_url" varchar;
  ALTER TABLE "_products_v_locales" ADD COLUMN "version_secondary_button_url" varchar;
  ALTER TABLE "short_links_locales" ADD CONSTRAINT "short_links_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."short_links"("id") ON DELETE cascade ON UPDATE no action;
  CREATE UNIQUE INDEX "short_links_locales_locale_parent_id_unique" ON "short_links_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "short_links_locales_parent_id_idx" ON "short_links_locales" USING btree ("_parent_id");`)

  // Each locale table is unique on (_locale, _parent_id): an existing 'en' row gets the address.
  await db.execute(sql`
  INSERT INTO "products_locales" ("external_url", "primary_button_url", "secondary_button_url", "_locale", "_parent_id")
    SELECT "external_url", "primary_button_url", "secondary_button_url", 'en'::"_locales", "id" FROM "products"
    WHERE "external_url" IS NOT NULL OR "primary_button_url" IS NOT NULL OR "secondary_button_url" IS NOT NULL
    ON CONFLICT ("_locale", "_parent_id") DO UPDATE SET "external_url" = EXCLUDED."external_url",
      "primary_button_url" = EXCLUDED."primary_button_url", "secondary_button_url" = EXCLUDED."secondary_button_url";
  INSERT INTO "_products_v_locales" ("version_external_url", "version_primary_button_url", "version_secondary_button_url", "_locale", "_parent_id")
    SELECT "version_external_url", "version_primary_button_url", "version_secondary_button_url", 'en'::"_locales", "id" FROM "_products_v"
    WHERE "version_external_url" IS NOT NULL OR "version_primary_button_url" IS NOT NULL OR "version_secondary_button_url" IS NOT NULL
    ON CONFLICT ("_locale", "_parent_id") DO UPDATE SET "version_external_url" = EXCLUDED."version_external_url",
      "version_primary_button_url" = EXCLUDED."version_primary_button_url",
      "version_secondary_button_url" = EXCLUDED."version_secondary_button_url";
  INSERT INTO "products_secondary_links_locales" ("url", "_locale", "_parent_id")
    SELECT "url", 'en'::"_locales", "id" FROM "products_secondary_links" WHERE "url" IS NOT NULL
    ON CONFLICT ("_locale", "_parent_id") DO UPDATE SET "url" = EXCLUDED."url";
  INSERT INTO "_products_v_version_secondary_links_locales" ("url", "_locale", "_parent_id")
    SELECT "url", 'en'::"_locales", "id" FROM "_products_v_version_secondary_links" WHERE "url" IS NOT NULL
    ON CONFLICT ("_locale", "_parent_id") DO UPDATE SET "url" = EXCLUDED."url";
  INSERT INTO "short_links_locales" ("destination", "_locale", "_parent_id")
    SELECT "destination", 'en'::"_locales", "id" FROM "short_links"
    ON CONFLICT ("_locale", "_parent_id") DO UPDATE SET "destination" = EXCLUDED."destination";`)

  // The nine shared columns stay for a rollback (above). New short links have no shared
  // destination; the other eight columns are nullable already.
  await db.execute(sql`
  ALTER TABLE "short_links" ALTER COLUMN "destination" DROP NOT NULL;`)
}

/**
 * Undoes the expand step: the English addresses go back into the shared columns (up keeps them),
 * and the locale columns are dropped. Other languages' own addresses are lost.
 *
 * After a rollback, the previous release may have written newer addresses, to the shared columns
 * only (this release never writes them). Its publish writes a product's locale rows and secondary
 * links again with NULL in the locale address columns, and each save it makes, draft or not, adds
 * a version with NULL there. A short link it creates has no locale row; one it edits keeps its
 * locale rows as they were. So each address comes from the release that wrote it last:
 * - A product with no address in its locale rows, in any language, keeps its shared ones: the
 *   previous release published it last, or it has none. Any other product takes its English ones,
 *   NULL included, so an address cleared on this release stays cleared.
 * - A version or secondary-link row takes its English address, or keeps its shared one where it
 *   has none: the rows this release writes have no shared address.
 * - A short link takes its English destination, else another language's, else keeps its shared
 *   one (the previous release created it). A product's link (the product's slug) keeps its shared
 *   destination if the product keeps its shared addresses and the link points at the product's
 *   shared external URL: the previous release's publish set it.
 * Two edits are still lost: a short link that the previous release changed by hand gets its
 * English destination from this release back, and a product whose every address was cleared on
 * this release gets its old shared ones back.
 */
export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  UPDATE "products" p SET "external_url" = l."external_url", "primary_button_url" = l."primary_button_url",
      "secondary_button_url" = l."secondary_button_url"
    FROM "products_locales" l WHERE l."_parent_id" = p."id" AND l."_locale" = 'en'
      AND EXISTS (SELECT 1 FROM "products_locales" a WHERE a."_parent_id" = p."id"
        AND COALESCE(a."external_url", a."primary_button_url", a."secondary_button_url") IS NOT NULL);
  UPDATE "_products_v" v SET "version_external_url" = COALESCE(l."version_external_url", v."version_external_url"),
      "version_primary_button_url" = COALESCE(l."version_primary_button_url", v."version_primary_button_url"),
      "version_secondary_button_url" = COALESCE(l."version_secondary_button_url", v."version_secondary_button_url")
    FROM "_products_v_locales" l WHERE l."_parent_id" = v."id" AND l."_locale" = 'en';
  UPDATE "products_secondary_links" s SET "url" = COALESCE(l."url", s."url")
    FROM "products_secondary_links_locales" l WHERE l."_parent_id" = s."id" AND l."_locale" = 'en';
  UPDATE "_products_v_version_secondary_links" s SET "url" = COALESCE(l."url", s."url")
    FROM "_products_v_version_secondary_links_locales" l WHERE l."_parent_id" = s."id" AND l."_locale" = 'en';
  UPDATE "short_links" s SET "destination" = COALESCE(
      (SELECT NULLIF(l."destination", '') FROM "short_links_locales" l WHERE l."_parent_id" = s."id" AND l."_locale" = 'en'),
      (SELECT l."destination" FROM "short_links_locales" l WHERE l."_parent_id" = s."id" AND l."destination" <> ''
        ORDER BY l."_locale" LIMIT 1),
      s."destination")
    WHERE NOT EXISTS (SELECT 1 FROM "products" p WHERE p."slug" = s."slug" AND p."external_url" = s."destination"
      AND NOT EXISTS (SELECT 1 FROM "products_locales" a WHERE a."_parent_id" = p."id"
        AND COALESCE(a."external_url", a."primary_button_url", a."secondary_button_url") IS NOT NULL));`)

  // English is required only on English saves, so a link created from the Hindi admin and then
  // emptied there has no address at all (null or ""), and /go/ answers 404. The shared column gets
  // its NOT NULL back, and the previous release's /go/ would fail on an active link with an empty
  // destination: such a link gets "" and is switched off, so it still answers 404 and keeps its
  // slug, UTM and notes.
  await db.execute(sql`
  UPDATE "short_links" SET "destination" = '', "active" = false WHERE "destination" IS NULL;
  ALTER TABLE "short_links" ALTER COLUMN "destination" SET NOT NULL;`)

  await db.execute(sql`
   DROP TABLE "short_links_locales" CASCADE;
  ALTER TABLE "products_secondary_links_locales" DROP COLUMN "url";
  ALTER TABLE "products_locales" DROP COLUMN "external_url";
  ALTER TABLE "products_locales" DROP COLUMN "primary_button_url";
  ALTER TABLE "products_locales" DROP COLUMN "secondary_button_url";
  ALTER TABLE "_products_v_version_secondary_links_locales" DROP COLUMN "url";
  ALTER TABLE "_products_v_locales" DROP COLUMN "version_external_url";
  ALTER TABLE "_products_v_locales" DROP COLUMN "version_primary_button_url";
  ALTER TABLE "_products_v_locales" DROP COLUMN "version_secondary_button_url";`)
}
