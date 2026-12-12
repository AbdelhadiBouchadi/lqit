CREATE TYPE "public"."deep_control" AS ENUM('agent', 'user');--> statement-breakpoint
CREATE TYPE "public"."deep_pause_reason" AS ENUM('bot_check', 'cookie_wall', 'sign_in', 'page_error', 'user');--> statement-breakpoint
CREATE TYPE "public"."deep_status" AS ENUM('queued', 'running', 'waiting_user', 'done', 'expired', 'failed', 'canceled');--> statement-breakpoint
ALTER TYPE "public"."lead_event_type" ADD VALUE 'deep_search_done';--> statement-breakpoint
CREATE TABLE "deep_analyses" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"lead_id" text NOT NULL,
	"search_id" text NOT NULL,
	"batch_id" text NOT NULL,
	"position" integer NOT NULL,
	"status" "deep_status" DEFAULT 'queued' NOT NULL,
	"control" "deep_control" DEFAULT 'agent' NOT NULL,
	"pause_reason" "deep_pause_reason",
	"skip_requested" boolean DEFAULT false NOT NULL,
	"browserbase_session_id" text,
	"trigger_run_id" text,
	"steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"score_before" integer,
	"score_after" integer,
	"browser_seconds" integer DEFAULT 0 NOT NULL,
	"pages_visited" integer DEFAULT 0 NOT NULL,
	"ai_requests" integer DEFAULT 0 NOT NULL,
	"counts_toward_cap" boolean DEFAULT true NOT NULL,
	"started_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"error_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lead_evidence" ADD COLUMN "screenshot" "bytea";--> statement-breakpoint
ALTER TABLE "lead_evidence" ADD COLUMN "deep_analysis_id" text;--> statement-breakpoint
ALTER TABLE "deep_analyses" ADD CONSTRAINT "deep_analyses_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deep_analyses" ADD CONSTRAINT "deep_analyses_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deep_analyses" ADD CONSTRAINT "deep_analyses_search_id_lead_searches_id_fk" FOREIGN KEY ("search_id") REFERENCES "public"."lead_searches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "deep_analyses_user_id_created_at_idx" ON "deep_analyses" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "deep_analyses_batch_id_position_idx" ON "deep_analyses" USING btree ("batch_id","position");--> statement-breakpoint
CREATE INDEX "deep_analyses_lead_id_idx" ON "deep_analyses" USING btree ("lead_id");--> statement-breakpoint
ALTER TABLE "lead_evidence" ADD CONSTRAINT "lead_evidence_deep_analysis_id_deep_analyses_id_fk" FOREIGN KEY ("deep_analysis_id") REFERENCES "public"."deep_analyses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lead_evidence_deep_analysis_id_idx" ON "lead_evidence" USING btree ("deep_analysis_id");