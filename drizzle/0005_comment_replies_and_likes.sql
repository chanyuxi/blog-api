CREATE TABLE "app"."comment_likes" (
	"comment_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "comment_likes_pk" PRIMARY KEY("comment_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "app"."entry_comments" RENAME COLUMN "parent_id" TO "root_id";--> statement-breakpoint
ALTER TABLE "app"."entry_comments" DROP CONSTRAINT "entry_comments_parent_check";--> statement-breakpoint
ALTER TABLE "app"."entry_comments" DROP CONSTRAINT "entry_comments_parent_id_entry_comments_id_fk";
--> statement-breakpoint
DROP INDEX "app"."entry_comments_parent_idx";--> statement-breakpoint
DROP INDEX "app"."entry_comments_entry_root_idx";--> statement-breakpoint
ALTER TABLE "app"."entry_comments" ADD COLUMN "reply_to_id" uuid;--> statement-breakpoint
-- All existing replies targeted their root. Preserve their original edit times.
ALTER TABLE "app"."entry_comments" DISABLE TRIGGER "entry_comments_updated_at";--> statement-breakpoint
UPDATE "app"."entry_comments" SET "reply_to_id" = "root_id" WHERE "root_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."entry_comments" ENABLE TRIGGER "entry_comments_updated_at";--> statement-breakpoint
ALTER TABLE "app"."comment_likes" ADD CONSTRAINT "comment_likes_comment_id_entry_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "app"."entry_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."comment_likes" ADD CONSTRAINT "comment_likes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "comment_likes_user_idx" ON "app"."comment_likes" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "app"."entry_comments" ADD CONSTRAINT "entry_comments_reply_to_id_entry_comments_id_fk" FOREIGN KEY ("reply_to_id") REFERENCES "app"."entry_comments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entry_comments" ADD CONSTRAINT "entry_comments_root_id_entry_comments_id_fk" FOREIGN KEY ("root_id") REFERENCES "app"."entry_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entry_comments_replies_idx" ON "app"."entry_comments" USING btree ("root_id","created_at","id") WHERE "app"."entry_comments"."deleted_at" is null and "app"."entry_comments"."root_id" is not null;--> statement-breakpoint
CREATE INDEX "entry_comments_reply_to_idx" ON "app"."entry_comments" USING btree ("reply_to_id") WHERE "app"."entry_comments"."reply_to_id" is not null;--> statement-breakpoint
CREATE INDEX "entry_comments_entry_root_idx" ON "app"."entry_comments" USING btree ("entry_id","created_at","id") WHERE "app"."entry_comments"."deleted_at" is null and "app"."entry_comments"."root_id" is null;--> statement-breakpoint
ALTER TABLE "app"."entry_comments" ADD CONSTRAINT "entry_comments_root_check" CHECK ("app"."entry_comments"."root_id" is null or "app"."entry_comments"."root_id" <> "app"."entry_comments"."id");--> statement-breakpoint
ALTER TABLE "app"."entry_comments" ADD CONSTRAINT "entry_comments_reply_to_check" CHECK ("app"."entry_comments"."reply_to_id" is null or ("app"."entry_comments"."root_id" is not null and "app"."entry_comments"."reply_to_id" <> "app"."entry_comments"."id"));
