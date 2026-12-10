CREATE TYPE "public"."lead_search_status" AS ENUM('queued', 'running', 'completed', 'failed', 'canceled');--> statement-breakpoint
CREATE TYPE "public"."lead_source" AS ENUM('overture', 'osm');--> statement-breakpoint
CREATE TYPE "public"."lead_status" AS ENUM('new', 'qualified', 'contacted', 'won', 'lost', 'discarded');--> statement-breakpoint
CREATE TYPE "public"."need_signal" AS ENUM('website_missing', 'website_broken', 'website_slow', 'website_no_https', 'social_only');--> statement-breakpoint
CREATE TYPE "public"."signal_source_kind" AS ENUM('places', 'website', 'pagespeed', 'social', 'deep_search');--> statement-breakpoint
CREATE TABLE "lead_evidence" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"lead_id" text NOT NULL,
	"signal_id" text,
	"url" text NOT NULL,
	"excerpt" text NOT NULL,
	"highlight" text,
	"fetched_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lead_searches" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"icp_id" text,
	"icp_snapshot" jsonb NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"places_release" text,
	"target_count" integer NOT NULL,
	"deep_search_best" boolean DEFAULT false NOT NULL,
	"status" "lead_search_status" DEFAULT 'queued' NOT NULL,
	"counts_toward_cap" boolean DEFAULT true NOT NULL,
	"trigger_run_id" text,
	"progress" jsonb DEFAULT '{"steps":[],"events":[]}'::jsonb NOT NULL,
	"ai_requests" integer DEFAULT 0 NOT NULL,
	"ai_request_budget" integer DEFAULT 0 NOT NULL,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"overpass_requests" integer DEFAULT 0 NOT NULL,
	"pages_fetched" integer DEFAULT 0 NOT NULL,
	"sites_checked" integer DEFAULT 0 NOT NULL,
	"places_found" integer DEFAULT 0 NOT NULL,
	"places_with_website" integer DEFAULT 0 NOT NULL,
	"places_with_social" integer DEFAULT 0 NOT NULL,
	"leads_found" integer DEFAULT 0 NOT NULL,
	"leads_new" integer DEFAULT 0 NOT NULL,
	"leads_known" integer DEFAULT 0 NOT NULL,
	"signal_counts" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"providers_used" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"started_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"error_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lead_signals" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"lead_id" text NOT NULL,
	"kind" "need_signal" NOT NULL,
	"points" integer NOT NULL,
	"source_kind" "signal_source_kind" NOT NULL,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"summary_key" text NOT NULL,
	"summary_params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"url" text,
	"detected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leads" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"search_id" text NOT NULL,
	"icp_id" text,
	"source" "lead_source" NOT NULL,
	"overture_id" text,
	"osm_type" text,
	"osm_id" bigint,
	"company_name" text NOT NULL,
	"category" text,
	"address" text,
	"locality" text,
	"lat" double precision,
	"lon" double precision,
	"phones" text[] DEFAULT '{}'::text[] NOT NULL,
	"emails" text[] DEFAULT '{}'::text[] NOT NULL,
	"website" text,
	"domain" text,
	"social_links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"source_confidence" real,
	"source_updated_at" timestamp with time zone,
	"site_contacts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"neighbourhood" text,
	"city_key" text,
	"fit_score" integer NOT NULL,
	"need_score" integer NOT NULL,
	"score" integer NOT NULL,
	"score_reason" text,
	"fit_criteria" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "lead_status" DEFAULT 'new' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leads_fit_score_range" CHECK ("leads"."fit_score" between 0 and 40),
	CONSTRAINT "leads_need_score_range" CHECK ("leads"."need_score" between 0 and 60),
	CONSTRAINT "leads_score_sum" CHECK ("leads"."score" = "leads"."fit_score" + "leads"."need_score")
);
--> statement-breakpoint
CREATE TABLE "overpass_cache" (
	"query_hash" text PRIMARY KEY NOT NULL,
	"response" jsonb NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lead_evidence" ADD CONSTRAINT "lead_evidence_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_evidence" ADD CONSTRAINT "lead_evidence_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_evidence" ADD CONSTRAINT "lead_evidence_signal_id_lead_signals_id_fk" FOREIGN KEY ("signal_id") REFERENCES "public"."lead_signals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_searches" ADD CONSTRAINT "lead_searches_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_searches" ADD CONSTRAINT "lead_searches_icp_id_icps_id_fk" FOREIGN KEY ("icp_id") REFERENCES "public"."icps"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_signals" ADD CONSTRAINT "lead_signals_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_signals" ADD CONSTRAINT "lead_signals_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_search_id_lead_searches_id_fk" FOREIGN KEY ("search_id") REFERENCES "public"."lead_searches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_icp_id_icps_id_fk" FOREIGN KEY ("icp_id") REFERENCES "public"."icps"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lead_evidence_lead_id_idx" ON "lead_evidence" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "lead_evidence_user_id_idx" ON "lead_evidence" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "lead_searches_user_id_created_at_idx" ON "lead_searches" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "lead_searches_created_at_idx" ON "lead_searches" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "lead_searches_icp_id_idx" ON "lead_searches" USING btree ("icp_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lead_signals_lead_id_kind_source_key" ON "lead_signals" USING btree ("lead_id","kind","source_kind");--> statement-breakpoint
CREATE INDEX "lead_signals_user_id_kind_idx" ON "lead_signals" USING btree ("user_id","kind");--> statement-breakpoint
CREATE UNIQUE INDEX "leads_user_id_overture_id_key" ON "leads" USING btree ("user_id","overture_id") WHERE "leads"."overture_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "leads_user_id_osm_key" ON "leads" USING btree ("user_id","osm_type","osm_id") WHERE "leads"."osm_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "leads_user_id_domain_key" ON "leads" USING btree ("user_id","domain") WHERE "leads"."domain" is not null;--> statement-breakpoint
CREATE INDEX "leads_user_id_score_idx" ON "leads" USING btree ("user_id","score");--> statement-breakpoint
CREATE INDEX "leads_user_id_need_score_idx" ON "leads" USING btree ("user_id","need_score");--> statement-breakpoint
CREATE INDEX "leads_user_id_fit_score_idx" ON "leads" USING btree ("user_id","fit_score");--> statement-breakpoint
CREATE INDEX "leads_user_id_status_idx" ON "leads" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "leads_user_id_created_at_idx" ON "leads" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "leads_search_id_idx" ON "leads" USING btree ("search_id");--> statement-breakpoint
CREATE INDEX "overpass_cache_expires_at_idx" ON "overpass_cache" USING btree ("expires_at");