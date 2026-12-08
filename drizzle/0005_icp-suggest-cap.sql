ALTER TABLE "business_profiles" ADD COLUMN "icp_suggest_day" date;--> statement-breakpoint
ALTER TABLE "business_profiles" ADD COLUMN "icp_suggest_count" integer DEFAULT 0 NOT NULL;