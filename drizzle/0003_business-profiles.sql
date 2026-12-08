CREATE TYPE "public"."profile_draft_status" AS ENUM('idle', 'drafting', 'ready', 'failed');--> statement-breakpoint
CREATE TABLE "business_profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"website_url" text,
	"company_name" text,
	"offer" text,
	"current_customers" text,
	"strengths" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"service_area" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ai_fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"source_pages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"draft_day" date,
	"draft_count" integer DEFAULT 0 NOT NULL,
	"draft_status" "profile_draft_status" DEFAULT 'idle' NOT NULL,
	"draft_run_id" text,
	"draft_error" text,
	"drafted_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_profiles_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
ALTER TABLE "business_profiles" ADD CONSTRAINT "business_profiles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;