CREATE TYPE "public"."draft_channel" AS ENUM('email', 'whatsapp', 'call');--> statement-breakpoint
CREATE TYPE "public"."draft_language" AS ENUM('fr', 'darija_latin');--> statement-breakpoint
CREATE TYPE "public"."draft_status" AS ENUM('drafting', 'ready', 'failed');--> statement-breakpoint
CREATE TABLE "outreach_drafts" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"lead_id" text NOT NULL,
	"channel" "draft_channel" NOT NULL,
	"language" "draft_language" NOT NULL,
	"subject" text,
	"body" text,
	"steps" jsonb,
	"signal_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "draft_status" DEFAULT 'drafting' NOT NULL,
	"trigger_run_id" text,
	"provider" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "business_profiles" ADD COLUMN "outreach_draft_day" date;--> statement-breakpoint
ALTER TABLE "business_profiles" ADD COLUMN "outreach_draft_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "outreach_drafts" ADD CONSTRAINT "outreach_drafts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outreach_drafts" ADD CONSTRAINT "outreach_drafts_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "outreach_drafts_lead_id_channel_language_key" ON "outreach_drafts" USING btree ("lead_id","channel","language");--> statement-breakpoint
CREATE INDEX "outreach_drafts_user_id_lead_id_idx" ON "outreach_drafts" USING btree ("user_id","lead_id");