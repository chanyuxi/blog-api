-- Do not expose legacy content as posts or discard soft-deleted entries.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "app"."entries" WHERE "kind" <> 'post') THEN
    RAISE EXCEPTION 'Non-post entries must be migrated before removing their kinds'
      USING HINT = 'Export and relocate all non-post entries, including soft-deleted rows, then retry.';
  END IF;
END;
$$;
--> statement-breakpoint
ALTER TYPE "app"."entry_kind" RENAME TO "entry_kind_old";--> statement-breakpoint
CREATE TYPE "app"."entry_kind" AS ENUM('post');--> statement-breakpoint
ALTER TABLE "app"."entries"
  ALTER COLUMN "kind" DROP DEFAULT,
  ALTER COLUMN "kind" TYPE "app"."entry_kind" USING "kind"::text::"app"."entry_kind",
  ALTER COLUMN "kind" SET DEFAULT 'post';--> statement-breakpoint
DROP TYPE "app"."entry_kind_old";--> statement-breakpoint
-- Refresh cached trigger plans that referenced the previous enum type.
CREATE OR REPLACE FUNCTION "app"."sync_published_posts_count"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  delta integer := 0;
BEGIN
  IF TG_OP <> 'INSERT' AND OLD.status = 'published' AND OLD.deleted_at IS NULL THEN
    delta := delta - 1;
  END IF;
  IF TG_OP <> 'DELETE' AND NEW.status = 'published' AND NEW.deleted_at IS NULL THEN
    delta := delta + 1;
  END IF;

  IF delta <> 0 THEN
    UPDATE "app"."site_counters"
    SET "value" = "value" + delta
    WHERE "name" = 'published_posts';
  END IF;

  RETURN NULL;
END;
$$;
