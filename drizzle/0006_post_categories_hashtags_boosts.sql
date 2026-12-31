CREATE TABLE "app"."categories" (
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"description" text,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"name" text NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	"slug" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categories_name_unique" UNIQUE("name"),
	CONSTRAINT "categories_slug_unique" UNIQUE("slug"),
	CONSTRAINT "categories_position_check" CHECK ("app"."categories"."position" >= 0),
	CONSTRAINT "categories_name_check" CHECK ("app"."categories"."name" <> '' and "app"."categories"."name" !~ '^[[:space:]]|[[:space:]]$'),
	CONSTRAINT "categories_slug_check" CHECK ("app"."categories"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "app"."comment_boosts" (
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"comment_id" uuid NOT NULL,
	CONSTRAINT "comment_boosts_body_check" CHECK (
      char_length("app"."comment_boosts"."body") between 1 and 16
      and "app"."comment_boosts"."body" !~ '[[:cntrl:]\u007f-\u009f\u2028\u2029]'
      and "app"."comment_boosts"."body" ~ '[^[:space:]\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000\ufeff]'
    )
);
--> statement-breakpoint
CREATE TABLE "app"."entry_boosts" (
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"entry_id" uuid NOT NULL,
	CONSTRAINT "entry_boosts_body_check" CHECK (
      char_length("app"."entry_boosts"."body") between 1 and 16
      and "app"."entry_boosts"."body" !~ '[[:cntrl:]\u007f-\u009f\u2028\u2029]'
      and "app"."entry_boosts"."body" ~ '[^[:space:]\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000\ufeff]'
    )
);
--> statement-breakpoint
CREATE TABLE "app"."entry_hashtags" (
	"entry_id" uuid NOT NULL,
	"position" smallint DEFAULT 0 NOT NULL,
	"hashtag_id" uuid NOT NULL,
	CONSTRAINT "entry_hashtags_pk" PRIMARY KEY("entry_id","hashtag_id"),
	CONSTRAINT "entry_hashtags_position_nonnegative_check" CHECK ("app"."entry_hashtags"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "app"."hashtags" (
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hashtags_name_length_check" CHECK (char_length("app"."hashtags"."name") between 1 and 24),
	CONSTRAINT "hashtags_name_check" CHECK ("app"."hashtags"."name" !~ '^[#[:space:]]|[[:space:]]$|[[:cntrl:]\u2028\u2029]'),
	CONSTRAINT "hashtags_normalized_name_not_blank_check" CHECK (char_length(trim("app"."hashtags"."normalized_name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "app"."entry_tags" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "app"."tags" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "app"."entry_tags" CASCADE;--> statement-breakpoint
DROP TABLE "app"."tags" CASCADE;--> statement-breakpoint
ALTER TABLE "app"."entries" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "app"."comment_boosts" ADD CONSTRAINT "comment_boosts_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."comment_boosts" ADD CONSTRAINT "comment_boosts_comment_id_entry_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "app"."entry_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entry_boosts" ADD CONSTRAINT "entry_boosts_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entry_boosts" ADD CONSTRAINT "entry_boosts_entry_id_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "app"."entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entry_hashtags" ADD CONSTRAINT "entry_hashtags_entry_id_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "app"."entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entry_hashtags" ADD CONSTRAINT "entry_hashtags_hashtag_id_hashtags_id_fk" FOREIGN KEY ("hashtag_id") REFERENCES "app"."hashtags"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "comment_boosts_target_author_unique" ON "app"."comment_boosts" USING btree ("comment_id","author_id");--> statement-breakpoint
CREATE INDEX "comment_boosts_target_created_idx" ON "app"."comment_boosts" USING btree ("comment_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "comment_boosts_author_idx" ON "app"."comment_boosts" USING btree ("author_id");--> statement-breakpoint
CREATE UNIQUE INDEX "entry_boosts_target_author_unique" ON "app"."entry_boosts" USING btree ("entry_id","author_id");--> statement-breakpoint
CREATE INDEX "entry_boosts_target_created_idx" ON "app"."entry_boosts" USING btree ("entry_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "entry_boosts_author_idx" ON "app"."entry_boosts" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "entry_hashtags_hashtag_id_idx" ON "app"."entry_hashtags" USING btree ("hashtag_id");--> statement-breakpoint
CREATE UNIQUE INDEX "hashtags_normalized_name_unique" ON "app"."hashtags" USING btree ("normalized_name");--> statement-breakpoint
CREATE INDEX "hashtags_name_trgm_idx" ON "app"."hashtags" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
ALTER TABLE "app"."entries" ADD CONSTRAINT "entries_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "app"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entries_category_published_idx" ON "app"."entries" USING btree ("category_id","published_at" DESC NULLS LAST,"created_at" DESC NULLS LAST,"id" DESC NULLS LAST) WHERE "app"."entries"."kind" = 'post' and "app"."entries"."status" = 'published' and "app"."entries"."deleted_at" is null;--> statement-breakpoint
INSERT INTO app.categories (slug, name, position)
VALUES ('chat', '闲聊', 0), ('tech', '技术', 1), ('news', '资讯', 2)
ON CONFLICT (slug) DO NOTHING;--> statement-breakpoint
-- Existing published posts need a category before the published-category constraint is added.
UPDATE "app"."entries"
SET "category_id" = (
  SELECT "id" FROM "app"."categories"
  WHERE "slug" = 'chat'
)
WHERE "kind" = 'post' AND "status" = 'published' AND "category_id" IS NULL;--> statement-breakpoint
ALTER TABLE "app"."entries" ADD CONSTRAINT "entries_published_category_check" CHECK ("app"."entries"."kind" <> 'post' or "app"."entries"."status" <> 'published' or "app"."entries"."category_id" is not null);
