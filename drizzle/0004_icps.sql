CREATE TYPE "public"."icp_origin" AS ENUM('manual', 'ai');--> statement-breakpoint
CREATE TYPE "public"."icp_status" AS ENUM('suggested', 'active');--> statement-breakpoint
CREATE TYPE "public"."icp_suggest_status" AS ENUM('idle', 'running', 'failed');--> statement-breakpoint
CREATE TYPE "public"."icp_target_size" AS ENUM('any', 'independent', 'small_chain', 'large');--> statement-breakpoint
CREATE TABLE "icps" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"sectors" jsonb NOT NULL,
	"cities" jsonb NOT NULL,
	"radius_km" integer NOT NULL,
	"target_size" "icp_target_size" DEFAULT 'any' NOT NULL,
	"signals" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"excludes" text,
	"status" "icp_status" DEFAULT 'active' NOT NULL,
	"origin" "icp_origin" DEFAULT 'manual' NOT NULL,
	"rationale" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "business_profiles" ADD COLUMN "icp_suggest_status" "icp_suggest_status" DEFAULT 'idle' NOT NULL;--> statement-breakpoint
ALTER TABLE "business_profiles" ADD COLUMN "icp_suggest_run_id" text;--> statement-breakpoint
ALTER TABLE "icps" ADD CONSTRAINT "icps_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "icps_user_id_status_updated_at_idx" ON "icps" USING btree ("user_id","status","updated_at");