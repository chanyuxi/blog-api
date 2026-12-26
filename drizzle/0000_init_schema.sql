CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE SCHEMA "app";
--> statement-breakpoint
CREATE SCHEMA "auth";
--> statement-breakpoint
CREATE TYPE "app"."entry_kind" AS ENUM('post', 'poetry', 'changelog', 'life_record');--> statement-breakpoint
CREATE TYPE "app"."entry_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE TYPE "app"."user_role" AS ENUM('user', 'admin', 'owner');--> statement-breakpoint
CREATE TABLE "auth"."account" (
	"access_token" text,
	"access_token_expires_at" timestamp with time zone,
	"account_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"id_token" text,
	"password" text,
	"provider_id" text NOT NULL,
	"refresh_token" text,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"updated_at" timestamp with time zone NOT NULL,
	"user_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth"."session" (
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ip_address" text,
	"token" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"user_agent" text,
	"user_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth"."user" (
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"image" text,
	"name" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth"."verification" (
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identifier" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"value" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."author_quotas" (
	"entry_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid PRIMARY KEY NOT NULL,
	CONSTRAINT "author_quotas_count_nonnegative_check" CHECK ("app"."author_quotas"."entry_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "app"."entries" (
	"author_id" uuid NOT NULL,
	"content_md" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"description" text,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "app"."entry_kind" DEFAULT 'post' NOT NULL,
	"last_edited_by" uuid,
	"published_at" timestamp with time zone,
	"slug" text NOT NULL,
	"status" "app"."entry_status" DEFAULT 'draft' NOT NULL,
	"title" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "entries_version_positive_check" CHECK ("app"."entries"."version" >= 1),
	CONSTRAINT "entries_title_not_blank_check" CHECK (char_length(trim("app"."entries"."title")) > 0),
	CONSTRAINT "entries_slug_not_blank_check" CHECK (char_length(trim("app"."entries"."slug")) > 0),
	CONSTRAINT "entries_published_at_check" CHECK ("app"."entries"."status" <> 'published' or "app"."entries"."published_at" is not null)
);
--> statement-breakpoint
CREATE TABLE "app"."entry_likes" (
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"entry_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "entry_likes_pk" PRIMARY KEY("user_id","entry_id")
);
--> statement-breakpoint
CREATE TABLE "app"."entry_renders" (
	"compiler_version" integer NOT NULL,
	"content_json" jsonb NOT NULL,
	"entry_id" uuid PRIMARY KEY NOT NULL,
	"rendered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"source_hash" text NOT NULL,
	CONSTRAINT "entry_renders_compiler_version_positive_check" CHECK ("app"."entry_renders"."compiler_version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "app"."entry_tags" (
	"entry_id" uuid NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	"tag_id" uuid NOT NULL,
	CONSTRAINT "entry_tags_pk" PRIMARY KEY("entry_id","tag_id"),
	CONSTRAINT "entry_tags_position_nonnegative_check" CHECK ("app"."entry_tags"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "app"."profiles" (
	"avatar_url" text,
	"bio" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"display_name" text,
	"profile_completed_at" timestamp with time zone,
	"role" "app"."user_role" DEFAULT 'user' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid PRIMARY KEY NOT NULL,
	CONSTRAINT "profiles_bio_length_check" CHECK ("app"."profiles"."bio" is null or char_length("app"."profiles"."bio") <= 500)
);
--> statement-breakpoint
CREATE TABLE "app"."site_counters" (
	"name" text PRIMARY KEY NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"value" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "site_counters_value_nonnegative_check" CHECK ("app"."site_counters"."value" >= 0),
	CONSTRAINT "site_counters_name_check" CHECK ("app"."site_counters"."name" in ('published_posts', 'users'))
);
--> statement-breakpoint
CREATE TABLE "app"."site_metrics_daily" (
	"day" date PRIMARY KEY NOT NULL,
	"likes" bigint DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"views" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "site_metrics_daily_likes_nonnegative_check" CHECK ("app"."site_metrics_daily"."likes" >= 0),
	CONSTRAINT "site_metrics_daily_views_nonnegative_check" CHECK ("app"."site_metrics_daily"."views" >= 0)
);
--> statement-breakpoint
CREATE TABLE "app"."tags" (
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tags_name_length_check" CHECK (char_length(trim("app"."tags"."name")) between 1 and 24),
	CONSTRAINT "tags_normalized_name_not_blank_check" CHECK (char_length(trim("app"."tags"."normalized_name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "auth"."account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth"."session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."author_quotas" ADD CONSTRAINT "author_quotas_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entries" ADD CONSTRAINT "entries_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entries" ADD CONSTRAINT "entries_last_edited_by_user_id_fk" FOREIGN KEY ("last_edited_by") REFERENCES "auth"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entry_likes" ADD CONSTRAINT "entry_likes_entry_id_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "app"."entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entry_likes" ADD CONSTRAINT "entry_likes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entry_renders" ADD CONSTRAINT "entry_renders_entry_id_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "app"."entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entry_tags" ADD CONSTRAINT "entry_tags_entry_id_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "app"."entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entry_tags" ADD CONSTRAINT "entry_tags_tag_id_tags_id_fk" FOREIGN KEY ("tag_id") REFERENCES "app"."tags"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."profiles" ADD CONSTRAINT "profiles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "auth_account_provider_account_unique" ON "auth"."account" USING btree ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "auth_account_user_id_idx" ON "auth"."account" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_session_token_unique" ON "auth"."session" USING btree ("token");--> statement-breakpoint
CREATE INDEX "auth_session_user_id_idx" ON "auth"."session" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_user_email_unique" ON "auth"."user" USING btree ("email");--> statement-breakpoint
CREATE INDEX "auth_verification_identifier_idx" ON "auth"."verification" USING btree ("identifier");--> statement-breakpoint
CREATE UNIQUE INDEX "entries_slug_unique" ON "app"."entries" USING btree ("slug") WHERE "app"."entries"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "entries_published_idx" ON "app"."entries" USING btree ("kind","published_at" DESC NULLS LAST,"created_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "app"."entries"."status" = 'published' and "app"."entries"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "entries_author_updated_idx" ON "app"."entries" USING btree ("author_id","updated_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "app"."entries"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "entries_title_trgm_idx" ON "app"."entries" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "entries_description_trgm_idx" ON "app"."entries" USING gin ("description" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "entry_likes_entry_id_idx" ON "app"."entry_likes" USING btree ("entry_id");--> statement-breakpoint
CREATE INDEX "entry_tags_tag_id_idx" ON "app"."entry_tags" USING btree ("tag_id");--> statement-breakpoint
CREATE UNIQUE INDEX "profiles_single_owner_idx" ON "app"."profiles" USING btree ("role") WHERE "app"."profiles"."role" = 'owner';--> statement-breakpoint
CREATE INDEX "profiles_display_name_trgm_idx" ON "app"."profiles" USING gin ("display_name" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "tags_normalized_name_unique" ON "app"."tags" USING btree ("normalized_name");--> statement-breakpoint
CREATE INDEX "tags_name_trgm_idx" ON "app"."tags" USING gin ("name" gin_trgm_ops);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "app"."set_updated_at"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "profiles_updated_at"
  BEFORE UPDATE ON "app"."profiles"
  FOR EACH ROW EXECUTE FUNCTION "app"."set_updated_at"();
--> statement-breakpoint
CREATE TRIGGER "entries_updated_at"
  BEFORE UPDATE ON "app"."entries"
  FOR EACH ROW EXECUTE FUNCTION "app"."set_updated_at"();
--> statement-breakpoint
CREATE TRIGGER "tags_updated_at"
  BEFORE UPDATE ON "app"."tags"
  FOR EACH ROW EXECUTE FUNCTION "app"."set_updated_at"();
--> statement-breakpoint
CREATE TRIGGER "site_metrics_daily_updated_at"
  BEFORE UPDATE ON "app"."site_metrics_daily"
  FOR EACH ROW EXECUTE FUNCTION "app"."set_updated_at"();
--> statement-breakpoint
CREATE TRIGGER "site_counters_updated_at"
  BEFORE UPDATE ON "app"."site_counters"
  FOR EACH ROW EXECUTE FUNCTION "app"."set_updated_at"();
--> statement-breakpoint
CREATE TRIGGER "author_quotas_updated_at"
  BEFORE UPDATE ON "app"."author_quotas"
  FOR EACH ROW EXECUTE FUNCTION "app"."set_updated_at"();
--> statement-breakpoint
INSERT INTO "app"."site_counters" ("name", "value")
VALUES ('published_posts', 0), ('users', 0)
ON CONFLICT ("name") DO NOTHING;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "app"."sync_published_posts_count"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  delta integer := 0;
  was_active boolean;
  is_active boolean;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.kind = 'post' AND NEW.status = 'published' AND NEW.deleted_at IS NULL THEN
      delta := 1;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.kind = 'post' AND OLD.status = 'published' AND OLD.deleted_at IS NULL THEN
      delta := -1;
    END IF;
  ELSE
    was_active := OLD.kind = 'post' AND OLD.status = 'published' AND OLD.deleted_at IS NULL;
    is_active := NEW.kind = 'post' AND NEW.status = 'published' AND NEW.deleted_at IS NULL;
    delta := is_active::int - was_active::int;
  END IF;

  IF delta <> 0 THEN
    UPDATE "app"."site_counters"
    SET "value" = "value" + delta
    WHERE "name" = 'published_posts';
  END IF;

  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "entries_sync_published_posts"
  AFTER INSERT OR UPDATE OR DELETE ON "app"."entries"
  FOR EACH ROW EXECUTE FUNCTION "app"."sync_published_posts_count"();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "app"."sync_users_count"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  delta integer := 0;
BEGIN
  IF TG_OP = 'INSERT' THEN
    delta := 1;
  ELSIF TG_OP = 'DELETE' THEN
    delta := -1;
  END IF;

  IF delta <> 0 THEN
    UPDATE "app"."site_counters"
    SET "value" = "value" + delta
    WHERE "name" = 'users';
  END IF;

  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "auth_user_sync_users_count"
  AFTER INSERT OR DELETE ON "auth"."user"
  FOR EACH ROW EXECUTE FUNCTION "app"."sync_users_count"();