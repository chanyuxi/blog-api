CREATE TABLE "app"."entry_comments" (
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"entry_id" uuid NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parent_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entry_comments_body_length_check" CHECK (char_length(trim("app"."entry_comments"."body")) between 1 and 2000),
	CONSTRAINT "entry_comments_parent_check" CHECK ("app"."entry_comments"."parent_id" is null or "app"."entry_comments"."parent_id" <> "app"."entry_comments"."id")
);
--> statement-breakpoint
ALTER TABLE "app"."entry_comments" ADD CONSTRAINT "entry_comments_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "auth"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entry_comments" ADD CONSTRAINT "entry_comments_entry_id_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "app"."entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."entry_comments" ADD CONSTRAINT "entry_comments_parent_id_entry_comments_id_fk" FOREIGN KEY ("parent_id") REFERENCES "app"."entry_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "entry_comments_entry_root_idx" ON "app"."entry_comments" USING btree ("entry_id","created_at","id") WHERE "app"."entry_comments"."deleted_at" is null and "app"."entry_comments"."parent_id" is null;--> statement-breakpoint
CREATE INDEX "entry_comments_parent_idx" ON "app"."entry_comments" USING btree ("parent_id","created_at","id") WHERE "app"."entry_comments"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "entry_comments_author_idx" ON "app"."entry_comments" USING btree ("author_id");--> statement-breakpoint
CREATE TRIGGER "entry_comments_updated_at"
  BEFORE UPDATE ON "app"."entry_comments"
  FOR EACH ROW EXECUTE FUNCTION "app"."set_updated_at"();