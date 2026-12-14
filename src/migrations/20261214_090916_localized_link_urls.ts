import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Link addresses become per language (docs/decisions.md, "Per-language link addresses"): a
 * product's external URL, its buttons' demo URLs, its secondary links' URLs and every short link's
 * destination move from the shared tables to the locale tables. Every existing value is copied into
 * the default language's ('en') row, inserting the row where there is none, before the shared
 * columns are dropped. Hindi starts empty, so it falls back to the English address.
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

  // Copy before anything is dropped. Each locale table is unique on (_locale, _parent_id).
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

  await db.execute(sql`
   ALTER TABLE "products_secondary_links" DROP COLUMN "url";
  ALTER TABLE "products" DROP COLUMN "external_url";
  ALTER TABLE "products" DROP COLUMN "primary_button_url";
  ALTER TABLE "products" DROP COLUMN "secondary_button_url";
  ALTER TABLE "_products_v_version_secondary_links" DROP COLUMN "url";
  ALTER TABLE "_products_v" DROP COLUMN "version_external_url";
  ALTER TABLE "_products_v" DROP COLUMN "version_primary_button_url";
  ALTER TABLE "_products_v" DROP COLUMN "version_secondary_button_url";
  ALTER TABLE "short_links" DROP COLUMN "destination";`)
}

/**
 * Copies the English addresses back into the shared columns. Other languages' own addresses are
 * lost. A short link needs a destination again: one saved without an English address keeps its
 * address in another language. One with no address in any language is switched off.
 */
export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "products_secondary_links" ADD COLUMN "url" varchar;
  ALTER TABLE "products" ADD COLUMN "external_url" varchar;
  ALTER TABLE "products" ADD COLUMN "primary_button_url" varchar;
  ALTER TABLE "products" ADD COLUMN "secondary_button_url" varchar;
  ALTER TABLE "_products_v_version_secondary_links" ADD COLUMN "url" varchar;
  ALTER TABLE "_products_v" ADD COLUMN "version_external_url" varchar;
  ALTER TABLE "_products_v" ADD COLUMN "version_primary_button_url" varchar;
  ALTER TABLE "_products_v" ADD COLUMN "version_secondary_button_url" varchar;
  ALTER TABLE "short_links" ADD COLUMN "destination" varchar;`)

  await db.execute(sql`
  UPDATE "products" p SET "external_url" = l."external_url", "primary_button_url" = l."primary_button_url",
      "secondary_button_url" = l."secondary_button_url"
    FROM "products_locales" l WHERE l."_parent_id" = p."id" AND l."_locale" = 'en';
  UPDATE "_products_v" v SET "version_external_url" = l."version_external_url",
      "version_primary_button_url" = l."version_primary_button_url",
      "version_secondary_button_url" = l."version_secondary_button_url"
    FROM "_products_v_locales" l WHERE l."_parent_id" = v."id" AND l."_locale" = 'en';
  UPDATE "products_secondary_links" s SET "url" = l."url"
    FROM "products_secondary_links_locales" l WHERE l."_parent_id" = s."id" AND l."_locale" = 'en';
  UPDATE "_products_v_version_secondary_links" s SET "url" = l."url"
    FROM "_products_v_version_secondary_links_locales" l WHERE l."_parent_id" = s."id" AND l."_locale" = 'en';
  UPDATE "short_links" s SET "destination" = COALESCE(
      (SELECT NULLIF(l."destination", '') FROM "short_links_locales" l WHERE l."_parent_id" = s."id" AND l."_locale" = 'en'),
      (SELECT l."destination" FROM "short_links_locales" l WHERE l."_parent_id" = s."id" AND l."destination" <> ''
        ORDER BY l."_locale" LIMIT 1));`)

  // English is required only on English saves, so a link created from the Hindi admin and then
  // emptied there has no address at all (null or ""), and /go/ answers 404. The old column is NOT
  // NULL, and the old /go/ would fail on an active link with an empty destination: such a link
  // gets "" and is switched off, so it still answers 404 and keeps its slug, UTM and notes.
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
