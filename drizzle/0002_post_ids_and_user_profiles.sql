ALTER TABLE "app"."entries" DROP CONSTRAINT "entries_slug_not_blank_check";--> statement-breakpoint
DROP INDEX "app"."entries_slug_unique";--> statement-breakpoint
ALTER TABLE "app"."entries" DROP COLUMN "slug";
--> statement-breakpoint
CREATE FUNCTION "app"."create_user_profile"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO "app"."profiles" ("user_id", "display_name")
  VALUES (NEW.id, NULLIF(regexp_replace(NEW.name, '^[[:space:]]+|[[:space:]]+$', '', 'g'), ''));
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "auth_user_create_profile"
  AFTER INSERT ON "auth"."user"
  FOR EACH ROW EXECUTE FUNCTION "app"."create_user_profile"();
--> statement-breakpoint
-- Leave existing profiles, including their roles and setup timestamps, untouched.
INSERT INTO "app"."profiles" ("user_id", "display_name")
SELECT u.id, NULLIF(regexp_replace(u.name, '^[[:space:]]+|[[:space:]]+$', '', 'g'), '')
FROM "auth"."user" AS u
ON CONFLICT ("user_id") DO NOTHING;
